import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientWsMessage,
  MoveResolution,
  PlayerSlot,
  PublicRoomState,
  ServerWsMessage,
} from '../shared/types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface SessionCredentials {
  roomCode: string;
  playerSlot: PlayerSlot;
  playerToken: string;
}

interface UseMultiplayerOptions {
  onMoveResolved?: (move: MoveResolution, room: PublicRoomState) => void;
}

export function useMultiplayer(options: UseMultiplayerOptions = {}) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [playerSlot, setPlayerSlot] = useState<PlayerSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const credsRef = useRef<SessionCredentials | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const unmountedRef = useRef(false);
  const onMoveResolvedRef = useRef(options.onMoveResolved);

  useEffect(() => {
    onMoveResolvedRef.current = options.onMoveResolved;
  }, [options.onMoveResolved]);

  const sendMessage = useCallback((msg: ClientWsMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setError('Connection to game server is unavailable. Reconnecting...');
      return false;
    }
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    setConnectionStatus(credsRef.current ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current) {
        ws.close();
        return;
      }
      reconnectAttemptRef.current = 0;
      setConnectionStatus('connected');

      // Re-authenticate automatically if we already belong to a room
      if (credsRef.current) {
        ws.send(
          JSON.stringify({
            type: 'reconnect_room',
            roomCode: credsRef.current.roomCode,
            playerToken: credsRef.current.playerToken,
          } satisfies ClientWsMessage),
        );
      }

      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' } satisfies ClientWsMessage));
        }
      }, 15_000);
    };

    ws.onmessage = (event) => {
      let msg: ServerWsMessage;
      try {
        msg = JSON.parse(event.data as string) as ServerWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'pong') return;

      if (msg.type === 'room_joined') {
        credsRef.current = {
          roomCode: msg.roomCode,
          playerSlot: msg.playerSlot,
          playerToken: msg.playerToken,
        };
        setPlayerSlot(msg.playerSlot);
        setRoom(msg.room);
        setError(null);
        setIsBusy(false);
        return;
      }

      if (msg.type === 'room_state') {
        setRoom(msg.room);
        setIsBusy(false);
        return;
      }

      if (msg.type === 'move_resolved') {
        setRoom(msg.room);
        setError(null);
        setIsBusy(false);
        onMoveResolvedRef.current?.(msg.move, msg.room);
        return;
      }

      if (msg.type === 'left_room') {
        credsRef.current = null;
        setPlayerSlot(null);
        setRoom(null);
        setError(null);
        setIsBusy(false);
        return;
      }

      if (msg.type === 'error') {
        setIsBusy(false);
        setError(msg.message);
        if (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'UNAUTHORIZED') {
          // Only clear stored creds if reconnect failed permanently
          if (credsRef.current && msg.code === 'ROOM_NOT_FOUND') {
            credsRef.current = null;
            setRoom(null);
            setPlayerSlot(null);
          }
        }
      }
    };

    ws.onclose = () => {
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (unmountedRef.current) return;

      setConnectionStatus(credsRef.current ? 'reconnecting' : 'disconnected');
      const delay = Math.min(4000, 600 * Math.pow(1.5, reconnectAttemptRef.current));
      reconnectAttemptRef.current += 1;

      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, delay);
    };

    ws.onerror = () => {
      // Handled by onclose
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const createRoom = useCallback(
    (playerName: string, maxPlayers: 2 | 3 = 2) => {
      setError(null);
      setIsBusy(true);
      const sent = sendMessage({ type: 'create_room', playerName, maxPlayers });
      if (!sent) setIsBusy(false);
    },
    [sendMessage],
  );

  const joinRoom = useCallback(
    (roomCode: string, playerName: string) => {
      setError(null);
      setIsBusy(true);
      const sent = sendMessage({
        type: 'join_room',
        roomCode: roomCode.trim().toUpperCase(),
        playerName,
      });
      if (!sent) setIsBusy(false);
    },
    [sendMessage],
  );

  const startGame = useCallback(() => {
    if (!credsRef.current) return;
    setError(null);
    sendMessage({
      type: 'start_game',
      roomCode: credsRef.current.roomCode,
      playerToken: credsRef.current.playerToken,
    });
  }, [sendMessage]);

  const placeOrb = useCallback(
    (row: number, col: number, expectedSequence: number) => {
      if (!credsRef.current) return false;
      setError(null);
      return sendMessage({
        type: 'place_orb',
        roomCode: credsRef.current.roomCode,
        playerToken: credsRef.current.playerToken,
        row,
        col,
        expectedSequence,
      });
    },
    [sendMessage],
  );

  const setRematchReady = useCallback(
    (ready: boolean) => {
      if (!credsRef.current) return;
      setError(null);
      sendMessage({
        type: 'rematch_ready',
        roomCode: credsRef.current.roomCode,
        playerToken: credsRef.current.playerToken,
        ready,
      });
    },
    [sendMessage],
  );

  const startRematch = useCallback(() => {
    if (!credsRef.current) return;
    setError(null);
    sendMessage({
      type: 'start_rematch',
      roomCode: credsRef.current.roomCode,
      playerToken: credsRef.current.playerToken,
    });
  }, [sendMessage]);

  const leaveRoom = useCallback(() => {
    if (!credsRef.current) {
      setRoom(null);
      setPlayerSlot(null);
      return;
    }
    sendMessage({
      type: 'leave_room',
      roomCode: credsRef.current.roomCode,
      playerToken: credsRef.current.playerToken,
    });
  }, [sendMessage]);

  const clearError = useCallback(() => setError(null), []);

  return {
    connectionStatus,
    room,
    playerSlot,
    error,
    isBusy,
    createRoom,
    joinRoom,
    startGame,
    placeOrb,
    setRematchReady,
    startRematch,
    leaveRoom,
    clearError,
  };
}
