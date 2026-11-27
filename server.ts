import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  countPlayerOrbs,
  createEmptyBoard,
  getActiveSlots,
  getPlayerColor,
  resolveMove,
  validateMove,
} from './src/shared/engine.ts';
import type {
  BoardGrid,
  ClientWsMessage,
  PlayerCount,
  PlayerFlags,
  PlayerSlot,
  PublicPlayerInfo,
  PublicRoomState,
  RoomStatus,
  ServerWsMessage,
} from './src/shared/types.ts';

interface PlayerRecord {
  slot: PlayerSlot;
  name: string;
  isHost: boolean;
  token: string;
  connected: boolean;
  rematchReady: boolean;
  socket: WebSocket | null;
  socketId: string | null;
}

interface RoomRecord {
  roomCode: string;
  maxPlayers: PlayerCount;
  status: RoomStatus;
  players: {
    1: PlayerRecord | null;
    2: PlayerRecord | null;
    3: PlayerRecord | null;
  };
  board: BoardGrid;
  currentTurn: PlayerSlot;
  hasPlaced: PlayerFlags;
  eliminated: PlayerFlags;
  winner: PlayerSlot | null;
  sequenceNumber: number;
  lastActivityAt: number;
}

interface SocketMeta {
  socketId: string;
  roomCode: string | null;
  playerSlot: PlayerSlot | null;
  isAlive: boolean;
}

const PORT = Number(process.env.PORT) || 3000;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

const rooms = new Map<string, RoomRecord>();
const socketMetaMap = new WeakMap<WebSocket, SocketMeta>();

function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
    }
    if (!rooms.has(code)) return code;
  }
  throw new Error('Failed to generate unique room code');
}

function tokensEqual(a: unknown, b: string): boolean {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function toPublicPlayer(p: PlayerRecord | null): PublicPlayerInfo | null {
  if (!p) return null;
  return {
    slot: p.slot,
    name: p.name,
    color: getPlayerColor(p.slot),
    isHost: p.isHost,
    connected: p.connected,
    rematchReady: p.rematchReady,
  };
}

function toPublicRoomState(room: RoomRecord): PublicRoomState {
  return {
    roomCode: room.roomCode,
    maxPlayers: room.maxPlayers,
    status: room.status,
    players: {
      1: toPublicPlayer(room.players[1]),
      2: toPublicPlayer(room.players[2]),
      3: toPublicPlayer(room.players[3]),
    },
    board: room.board,
    currentTurn: room.currentTurn,
    hasPlaced: { ...room.hasPlaced },
    eliminated: { ...room.eliminated },
    winner: room.winner,
    sequenceNumber: room.sequenceNumber,
    orbCounts: countPlayerOrbs(room.board),
  };
}

function send(ws: WebSocket | null, payload: ServerWsMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoom(room: RoomRecord, payload: ServerWsMessage): void {
  for (const slot of [1, 2, 3] as const) {
    send(room.players[slot]?.socket ?? null, payload);
  }
}

function sendError(
  ws: WebSocket,
  code: Extract<ServerWsMessage, { type: 'error' }>['code'],
  message: string,
): void {
  send(ws, { type: 'error', code, message });
}

function authenticatePlayer(
  room: RoomRecord,
  token: unknown,
): PlayerRecord | null {
  for (const slot of getActiveSlots(room.maxPlayers)) {
    const p = room.players[slot];
    if (p && tokensEqual(token, p.token)) {
      return p;
    }
  }
  return null;
}

function handleMessage(ws: WebSocket, raw: string): void {
  let msg: ClientWsMessage;
  try {
    msg = JSON.parse(raw) as ClientWsMessage;
  } catch {
    sendError(ws, 'BAD_REQUEST', 'Malformed message payload.');
    return;
  }

  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
    sendError(ws, 'BAD_REQUEST', 'Invalid message structure.');
    return;
  }

  const meta = socketMetaMap.get(ws);
  if (!meta) return;

  if (msg.type === 'ping') {
    send(ws, { type: 'pong' });
    return;
  }

  if (msg.type === 'create_room') {
    const maxPlayers: PlayerCount = msg.maxPlayers === 3 ? 3 : 2;
    const roomCode = generateRoomCode();
    const token = crypto.randomBytes(24).toString('hex');
    const hostPlayer: PlayerRecord = {
      slot: 1,
      name: sanitizePlayerName(msg.playerName, 'Player 1'),
      isHost: true,
      token,
      connected: true,
      rematchReady: false,
      socket: ws,
      socketId: meta.socketId,
    };

    const room: RoomRecord = {
      roomCode,
      maxPlayers,
      status: 'LOBBY',
      players: { 1: hostPlayer, 2: null, 3: null },
      board: createEmptyBoard(),
      currentTurn: 1,
      hasPlaced: { 1: false, 2: false, 3: false },
      eliminated: { 1: false, 2: false, 3: false },
      winner: null,
      sequenceNumber: 0,
      lastActivityAt: Date.now(),
    };

    rooms.set(roomCode, room);
    meta.roomCode = roomCode;
    meta.playerSlot = 1;

    send(ws, {
      type: 'room_joined',
      roomCode,
      playerSlot: 1,
      playerToken: token,
      room: toPublicRoomState(room),
    });
    return;
  }

  if (msg.type === 'join_room') {
    const roomCode = normalizeRoomCode(msg.roomCode);
    if (!roomCode) {
      sendError(
        ws,
        'INVALID_ROOM_CODE',
        'Invalid room code. Enter a 6-character alphanumeric code.',
      );
      return;
    }

    const room = rooms.get(roomCode);
    if (!room) {
      sendError(ws, 'ROOM_NOT_FOUND', 'Room does not exist. Check the code and try again.');
      return;
    }

    if (room.status !== 'LOBBY') {
      sendError(
        ws,
        'GAME_ALREADY_STARTED',
        'This game has already started and the room is locked.',
      );
      return;
    }

    const activeSlots = getActiveSlots(room.maxPlayers);
    const openSlot = activeSlots.find((s) => s !== 1 && room.players[s] === null);

    if (!openSlot) {
      sendError(
        ws,
        'ROOM_FULL',
        `This room is full. Only ${room.maxPlayers} players are allowed.`,
      );
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    const joiningPlayer: PlayerRecord = {
      slot: openSlot,
      name: sanitizePlayerName(msg.playerName, `Player ${openSlot}`),
      isHost: false,
      token,
      connected: true,
      rematchReady: false,
      socket: ws,
      socketId: meta.socketId,
    };

    room.players[openSlot] = joiningPlayer;
    room.lastActivityAt = Date.now();
    meta.roomCode = roomCode;
    meta.playerSlot = openSlot;

    const publicState = toPublicRoomState(room);
    send(ws, {
      type: 'room_joined',
      roomCode,
      playerSlot: openSlot,
      playerToken: token,
      room: publicState,
    });

    for (const slot of activeSlots) {
      if (slot !== openSlot) {
        send(room.players[slot]?.socket ?? null, {
          type: 'room_state',
          room: publicState,
        });
      }
    }
    return;
  }

  if (msg.type === 'reconnect_room') {
    const roomCode = normalizeRoomCode(msg.roomCode);
    if (!roomCode) {
      sendError(ws, 'INVALID_ROOM_CODE', 'Invalid room code.');
      return;
    }
    const room = rooms.get(roomCode);
    if (!room) {
      sendError(ws, 'ROOM_NOT_FOUND', 'Room no longer exists.');
      return;
    }

    const player = authenticatePlayer(room, msg.playerToken);
    if (!player) {
      sendError(ws, 'UNAUTHORIZED', 'Session token could not be verified for this room.');
      return;
    }

    const previousSocket = player.socket;
    player.socket = ws;
    player.socketId = meta.socketId;
    player.connected = true;
    room.lastActivityAt = Date.now();

    meta.roomCode = roomCode;
    meta.playerSlot = player.slot;

    if (previousSocket && previousSocket !== ws && previousSocket.readyState === WebSocket.OPEN) {
      previousSocket.close(4001, 'Replaced by new connection');
    }

    const publicState = toPublicRoomState(room);
    send(ws, {
      type: 'room_joined',
      roomCode,
      playerSlot: player.slot,
      playerToken: player.token,
      room: publicState,
    });

    for (const slot of getActiveSlots(room.maxPlayers)) {
      if (slot !== player.slot) {
        send(room.players[slot]?.socket ?? null, {
          type: 'room_state',
          room: publicState,
        });
      }
    }
    return;
  }

  // Remaining commands require a valid room & authenticated player token
  const roomCode = normalizeRoomCode(msg.roomCode);
  if (!roomCode) {
    sendError(ws, 'INVALID_ROOM_CODE', 'Invalid room code.');
    return;
  }
  const room = rooms.get(roomCode);
  if (!room) {
    sendError(ws, 'ROOM_NOT_FOUND', 'Room does not exist.');
    return;
  }

  const player = authenticatePlayer(room, msg.playerToken);
  if (!player) {
    sendError(ws, 'UNAUTHORIZED', 'Unauthorized action.');
    return;
  }

  room.lastActivityAt = Date.now();
  const activeSlots = getActiveSlots(room.maxPlayers);

  if (msg.type === 'start_game') {
    if (!player.isHost) {
      sendError(ws, 'UNAUTHORIZED', 'Only the host can start the match.');
      return;
    }
    if (room.status !== 'LOBBY') {
      sendError(ws, 'GAME_ALREADY_STARTED', 'Match is already active.');
      return;
    }
    if (activeSlots.some((s) => !room.players[s])) {
      sendError(
        ws,
        'NOT_READY',
        `All ${room.maxPlayers} players must join the lobby before starting.`,
      );
      return;
    }
    if (activeSlots.some((s) => !room.players[s]?.connected)) {
      sendError(ws, 'NOT_READY', 'All players must be connected to start.');
      return;
    }

    room.status = 'IN_PROGRESS';
    room.board = createEmptyBoard();
    room.currentTurn = 1;
    room.hasPlaced = { 1: false, 2: false, 3: false };
    room.eliminated = { 1: false, 2: false, 3: false };
    room.winner = null;
    room.sequenceNumber = 0;

    broadcastRoom(room, {
      type: 'room_state',
      room: toPublicRoomState(room),
    });
    return;
  }

  if (msg.type === 'place_orb') {
    if (room.status !== 'IN_PROGRESS') {
      sendError(ws, 'INVALID_MOVE', 'Match is not currently in progress.');
      return;
    }
    if (player.slot !== room.currentTurn) {
      sendError(ws, 'NOT_YOUR_TURN', 'Wait for your turn before placing an orb.');
      return;
    }
    if (msg.expectedSequence !== room.sequenceNumber) {
      sendError(
        ws,
        'STALE_SEQUENCE',
        'Move out of sync with the latest board state. Syncing now.',
      );
      send(ws, { type: 'room_state', room: toPublicRoomState(room) });
      return;
    }

    const validation = validateMove(room.board, msg.row, msg.col, player.slot);
    if (!validation.valid) {
      sendError(ws, 'INVALID_MOVE', validation.reason);
      return;
    }

    const nextSeq = room.sequenceNumber + 1;
    const resolution = resolveMove(
      room.board,
      msg.row,
      msg.col,
      player.slot,
      room.hasPlaced,
      nextSeq,
      room.maxPlayers,
      room.eliminated,
    );

    room.sequenceNumber = nextSeq;
    room.board = resolution.finalBoard;
    room.hasPlaced = resolution.hasPlaced;
    room.eliminated = resolution.eliminated;
    room.currentTurn = resolution.nextTurn;
    room.winner = resolution.winner;

    if (resolution.winner !== null) {
      room.status = 'FINISHED';
      for (const s of activeSlots) {
        if (room.players[s]) room.players[s]!.rematchReady = false;
      }
    }

    broadcastRoom(room, {
      type: 'move_resolved',
      move: resolution,
      room: toPublicRoomState(room),
    });
    return;
  }

  if (msg.type === 'rematch_ready') {
    if (room.status !== 'FINISHED') {
      sendError(ws, 'BAD_REQUEST', 'Match must be finished before readying for a rematch.');
      return;
    }
    player.rematchReady = Boolean(msg.ready);
    broadcastRoom(room, {
      type: 'room_state',
      room: toPublicRoomState(room),
    });
    return;
  }

  if (msg.type === 'start_rematch') {
    if (!player.isHost) {
      sendError(ws, 'UNAUTHORIZED', 'Only the host can start the rematch.');
      return;
    }
    if (room.status !== 'FINISHED') {
      sendError(ws, 'BAD_REQUEST', 'Match is not finished.');
      return;
    }
    if (activeSlots.some((s) => !room.players[s] || !room.players[s]!.rematchReady)) {
      sendError(ws, 'NOT_READY', 'All players must click Play Again before starting.');
      return;
    }

    room.status = 'IN_PROGRESS';
    room.board = createEmptyBoard();
    room.currentTurn = 1;
    room.hasPlaced = { 1: false, 2: false, 3: false };
    room.eliminated = { 1: false, 2: false, 3: false };
    room.winner = null;
    room.sequenceNumber += 1;
    for (const s of activeSlots) {
      if (room.players[s]) room.players[s]!.rematchReady = false;
    }

    broadcastRoom(room, {
      type: 'room_state',
      room: toPublicRoomState(room),
    });
    return;
  }

  if (msg.type === 'leave_room') {
    meta.roomCode = null;
    meta.playerSlot = null;

    if (room.status === 'LOBBY' && player.slot !== 1) {
      room.players[player.slot] = null;
      send(ws, { type: 'left_room' });
      broadcastRoom(room, { type: 'room_state', room: toPublicRoomState(room) });
      return;
    }

    player.connected = false;
    if (player.socketId === meta.socketId) {
      player.socket = null;
      player.socketId = null;
    }
    send(ws, { type: 'left_room' });
    broadcastRoom(room, { type: 'room_state', room: toPublicRoomState(room) });
    return;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const socketId = crypto.randomUUID();
    socketMetaMap.set(ws, {
      socketId,
      roomCode: null,
      playerSlot: null,
      isAlive: true,
    });

    ws.on('pong', () => {
      const meta = socketMetaMap.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      handleMessage(ws, text);
    });

    ws.on('close', () => {
      const meta = socketMetaMap.get(ws);
      if (!meta || !meta.roomCode || !meta.playerSlot) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players[meta.playerSlot];
      if (!player || player.socketId !== meta.socketId) return;

      player.connected = false;
      player.socket = null;
      player.socketId = null;
      room.lastActivityAt = Date.now();

      broadcastRoom(room, {
        type: 'room_state',
        room: toPublicRoomState(room),
      });
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const ws of wss.clients) {
      const meta = socketMetaMap.get(ws);
      if (!meta) continue;
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }

    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const anyConnected = ([1, 2, 3] as const).some(
        (s) => room.players[s]?.connected ?? false,
      );
      if (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        rooms.delete(code);
      }
    }
  }, 15_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CHAIN REACTION server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
