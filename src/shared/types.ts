export const BOARD_ROWS = 6;
export const BOARD_COLS = 9;
export const TOTAL_CELLS = BOARD_ROWS * BOARD_COLS; // 54

export type PlayerCount = 2 | 3;
export type PlayerSlot = 1 | 2 | 3;
export type CellOwner = 0 | PlayerSlot;
export type PlayerColor = 'RED' | 'BLUE' | 'GREEN';
export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';
export type BotDifficulty = 'normal' | 'hard';

export interface CellState {
  owner: CellOwner;
  count: number;
}

export type BoardGrid = CellState[][];

export interface Coord {
  row: number;
  col: number;
}

export interface ExplosionEvent {
  from: Coord;
  player: PlayerSlot;
  targets: Array<{
    to: Coord;
    convertedOpponent: boolean;
  }>;
}

export interface ReactionWave {
  waveIndex: number;
  explosions: ExplosionEvent[];
  boardAfterWave: BoardGrid;
}

export interface PlayerFlags {
  1: boolean;
  2: boolean;
  3: boolean;
}

export interface PlayerCounts {
  1: number;
  2: number;
  3: number;
}

export interface MoveResolution {
  sequenceNumber: number;
  player: PlayerSlot;
  placedAt: Coord;
  boardAfterPlace: BoardGrid;
  waves: ReactionWave[];
  finalBoard: BoardGrid;
  hasPlaced: PlayerFlags;
  eliminated: PlayerFlags;
  nextTurn: PlayerSlot;
  winner: PlayerSlot | null;
}

export interface PublicPlayerInfo {
  slot: PlayerSlot;
  name: string;
  color: PlayerColor;
  isHost: boolean;
  connected: boolean;
  rematchReady: boolean;
  isBot?: boolean;
}

export interface PublicRoomState {
  roomCode: string;
  maxPlayers: PlayerCount;
  status: RoomStatus;
  players: {
    1: PublicPlayerInfo | null;
    2: PublicPlayerInfo | null;
    3: PublicPlayerInfo | null;
  };
  board: BoardGrid;
  currentTurn: PlayerSlot;
  hasPlaced: PlayerFlags;
  eliminated: PlayerFlags;
  winner: PlayerSlot | null;
  sequenceNumber: number;
  orbCounts: PlayerCounts;
}

export type ClientWsMessage =
  | { type: 'create_room'; playerName: string; maxPlayers?: PlayerCount }
  | { type: 'join_room'; roomCode: string; playerName: string }
  | { type: 'reconnect_room'; roomCode: string; playerToken: string }
  | { type: 'start_game'; roomCode: string; playerToken: string }
  | {
      type: 'place_orb';
      roomCode: string;
      playerToken: string;
      row: number;
      col: number;
      expectedSequence: number;
    }
  | { type: 'rematch_ready'; roomCode: string; playerToken: string; ready: boolean }
  | { type: 'start_rematch'; roomCode: string; playerToken: string }
  | { type: 'leave_room'; roomCode: string; playerToken: string }
  | { type: 'ping' };

export type ServerWsMessage =
  | {
      type: 'room_joined';
      roomCode: string;
      playerSlot: PlayerSlot;
      playerToken: string;
      room: PublicRoomState;
    }
  | {
      type: 'room_state';
      room: PublicRoomState;
    }
  | {
      type: 'move_resolved';
      move: MoveResolution;
      room: PublicRoomState;
    }
  | {
      type: 'error';
      code:
        | 'INVALID_ROOM_CODE'
        | 'ROOM_NOT_FOUND'
        | 'ROOM_FULL'
        | 'GAME_ALREADY_STARTED'
        | 'UNAUTHORIZED'
        | 'INVALID_MOVE'
        | 'NOT_YOUR_TURN'
        | 'STALE_SEQUENCE'
        | 'NOT_READY'
        | 'BAD_REQUEST';
      message: string;
    }
  | { type: 'left_room' }
  | { type: 'pong' };
