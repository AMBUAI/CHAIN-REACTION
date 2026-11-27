import { useCallback, useEffect, useRef, useState } from 'react';
import { GameBoard } from './components/GameBoard';
import { GameHeader } from './components/GameHeader';
import { LobbyView } from './components/LobbyView';
import { MainMenu } from './components/MainMenu';
import { VictoryModal } from './components/VictoryModal';
import { useMultiplayer } from './hooks/useMultiplayer';
import { chooseBotMove } from './shared/bot';
import {
  countPlayerOrbs,
  createEmptyBoard,
  resolveMove,
  validateMove,
} from './shared/engine';
import type {
  BotDifficulty,
  MoveResolution,
  PlayerCount,
  PlayerSlot,
  PublicRoomState,
} from './shared/types';
import { soundEngine } from './utils/sound';

interface BotMatchConfig {
  playerName: string;
  maxPlayers: PlayerCount;
  difficulty: BotDifficulty;
}

function createBotRoomState(config: BotMatchConfig, sequenceNumber = 0): PublicRoomState {
  const board = createEmptyBoard();
  return {
    roomCode: 'VSBOT',
    maxPlayers: config.maxPlayers,
    status: 'IN_PROGRESS',
    players: {
      1: {
        slot: 1,
        name: config.playerName,
        color: 'RED',
        isHost: true,
        connected: true,
        rematchReady: false,
        isBot: false,
      },
      2: {
        slot: 2,
        name: 'Bot Nova',
        color: 'BLUE',
        isHost: false,
        connected: true,
        rematchReady: true,
        isBot: true,
      },
      3:
        config.maxPlayers === 3
          ? {
              slot: 3,
              name: 'Bot Orion',
              color: 'GREEN',
              isHost: false,
              connected: true,
              rematchReady: true,
              isBot: true,
            }
          : null,
    },
    board,
    currentTurn: 1,
    hasPlaced: { 1: false, 2: false, 3: false },
    eliminated: { 1: false, 2: false, 3: false },
    winner: null,
    sequenceNumber,
    orbCounts: countPlayerOrbs(board),
  };
}

export default function App() {
  const [moveQueue, setMoveQueue] = useState<MoveResolution[]>([]);
  const [showVictoryModal, setShowVictoryModal] = useState(false);

  // Local VS Bot state
  const [botConfig, setBotConfig] = useState<BotMatchConfig | null>(null);
  const [botRoom, setBotRoom] = useState<PublicRoomState | null>(null);

  const playerSlotRef = useRef<PlayerSlot | null>(null);
  const moveQueueRef = useRef<MoveResolution[]>([]);

  const handleMoveResolved = useCallback((move: MoveResolution, _room: PublicRoomState) => {
    setMoveQueue((prev) => {
      const next = [...prev, move];
      moveQueueRef.current = next;
      return next;
    });
  }, []);

  const {
    connectionStatus,
    room: onlineRoom,
    playerSlot: onlineSlot,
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
  } = useMultiplayer({ onMoveResolved: handleMoveResolved });

  const isBotMode = botRoom !== null;
  const activeRoom = isBotMode ? botRoom : onlineRoom;
  const activeSlot: PlayerSlot | null = isBotMode ? 1 : onlineSlot;

  useEffect(() => {
    playerSlotRef.current = activeSlot;
  }, [activeSlot]);

  useEffect(() => {
    if (!activeRoom) {
      moveQueueRef.current = [];
      setMoveQueue([]);
      setShowVictoryModal(false);
      return;
    }
    if (activeRoom.status === 'IN_PROGRESS' && activeRoom.winner === null) {
      setShowVictoryModal(false);
    }
    if (activeRoom.status === 'FINISHED' && moveQueue.length === 0) {
      setShowVictoryModal(true);
    }
  }, [activeRoom, moveQueue.length]);

  const activeMove = moveQueue[0] ?? null;

  // Bot turn scheduler (runs only after previous animations settle)
  useEffect(() => {
    if (!isBotMode || !botRoom || !botConfig) return;
    if (botRoom.status !== 'IN_PROGRESS') return;
    if (moveQueue.length > 0) return;

    const currentPlayer = botRoom.players[botRoom.currentTurn];
    if (!currentPlayer?.isBot) return;

    const timer = window.setTimeout(() => {
      const botSlot = botRoom.currentTurn;
      const moveCoord = chooseBotMove(
        botRoom.board,
        botSlot,
        botRoom.hasPlaced,
        botRoom.eliminated,
        botRoom.maxPlayers,
        botConfig.difficulty,
      );
      if (!moveCoord) return;

      const nextSeq = botRoom.sequenceNumber + 1;
      const resolution = resolveMove(
        botRoom.board,
        moveCoord.row,
        moveCoord.col,
        botSlot,
        botRoom.hasPlaced,
        nextSeq,
        botRoom.maxPlayers,
        botRoom.eliminated,
      );

      setBotRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          board: resolution.finalBoard,
          hasPlaced: resolution.hasPlaced,
          eliminated: resolution.eliminated,
          currentTurn: resolution.nextTurn,
          winner: resolution.winner,
          sequenceNumber: nextSeq,
          status: resolution.winner !== null ? 'FINISHED' : 'IN_PROGRESS',
          orbCounts: countPlayerOrbs(resolution.finalBoard),
        };
      });

      setMoveQueue((prev) => {
        const next = [...prev, resolution];
        moveQueueRef.current = next;
        return next;
      });
    }, 550);

    return () => window.clearTimeout(timer);
  }, [isBotMode, botRoom, botConfig, moveQueue.length]);

  const handleAnimationComplete = useCallback((completedSeq: number) => {
    const finishedMove = moveQueueRef.current.find(
      (m) => m.sequenceNumber === completedSeq,
    );
    const nextQueue = moveQueueRef.current.filter(
      (m) => m.sequenceNumber !== completedSeq,
    );
    moveQueueRef.current = nextQueue;
    setMoveQueue(nextQueue);

    if (finishedMove) {
      if (finishedMove.winner !== null) {
        soundEngine.playVictory(finishedMove.winner === playerSlotRef.current);
        setShowVictoryModal(true);
      } else {
        soundEngine.playTurnChange(finishedMove.nextTurn === playerSlotRef.current);
      }
    }
  }, []);

  const handleStartBotMatch = useCallback(
    (playerName: string, maxPlayers: PlayerCount, difficulty: BotDifficulty) => {
      const cfg: BotMatchConfig = { playerName, maxPlayers, difficulty };
      moveQueueRef.current = [];
      setMoveQueue([]);
      setShowVictoryModal(false);
      setBotConfig(cfg);
      setBotRoom(createBotRoomState(cfg, 0));
    },
    [],
  );

  const handleBotRematch = useCallback(() => {
    if (!botConfig) return;
    moveQueueRef.current = [];
    setMoveQueue([]);
    setShowVictoryModal(false);
    setBotRoom((prev) => createBotRoomState(botConfig, (prev?.sequenceNumber ?? 0) + 1));
  }, [botConfig]);

  const handleLeave = useCallback(() => {
    if (isBotMode) {
      moveQueueRef.current = [];
      setMoveQueue([]);
      setShowVictoryModal(false);
      setBotRoom(null);
      setBotConfig(null);
      return;
    }
    leaveRoom();
  }, [isBotMode, leaveRoom]);

  const handleCellClick = useCallback(
    (row: number, col: number) => {
      if (!activeRoom || !activeSlot) return;
      if (activeRoom.status !== 'IN_PROGRESS') return;
      if (moveQueue.length > 0) return;
      if (activeRoom.currentTurn !== activeSlot) return;

      if (isBotMode && botRoom) {
        const check = validateMove(botRoom.board, row, col, activeSlot);
        if (!check.valid) return;

        const nextSeq = botRoom.sequenceNumber + 1;
        const resolution = resolveMove(
          botRoom.board,
          row,
          col,
          activeSlot,
          botRoom.hasPlaced,
          nextSeq,
          botRoom.maxPlayers,
          botRoom.eliminated,
        );

        setBotRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            board: resolution.finalBoard,
            hasPlaced: resolution.hasPlaced,
            eliminated: resolution.eliminated,
            currentTurn: resolution.nextTurn,
            winner: resolution.winner,
            sequenceNumber: nextSeq,
            status: resolution.winner !== null ? 'FINISHED' : 'IN_PROGRESS',
            orbCounts: countPlayerOrbs(resolution.finalBoard),
          };
        });

        setMoveQueue((prev) => {
          const next = [...prev, resolution];
          moveQueueRef.current = next;
          return next;
        });
        return;
      }

      placeOrb(row, col, activeRoom.sequenceNumber);
    },
    [activeRoom, activeSlot, moveQueue.length, isBotMode, botRoom, placeOrb],
  );

  // 1. Main Menu
  if (!activeRoom || !activeSlot) {
    return (
      <MainMenu
        connectionStatus={connectionStatus}
        error={error}
        isBusy={isBusy}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
        onStartBotMatch={handleStartBotMatch}
        onClearError={clearError}
      />
    );
  }

  // 2. Multiplayer Lobby (online only)
  if (!isBotMode && activeRoom.status === 'LOBBY') {
    return (
      <LobbyView
        room={activeRoom}
        playerSlot={activeSlot}
        error={error}
        onStartGame={startGame}
        onLeaveRoom={handleLeave}
      />
    );
  }

  // 3. Active Match & Victory Screen
  return (
    <main className="arena-backdrop min-h-[100dvh] flex flex-col justify-between px-3 sm:px-6 py-4 sm:py-6">
      <div className="w-full flex-1 flex flex-col items-center justify-center gap-4">
        <GameHeader
          room={activeRoom}
          mySlot={activeSlot}
          connectionStatus={connectionStatus}
          isResolvingMove={activeMove !== null}
          isBotMode={isBotMode}
          botDifficulty={botConfig?.difficulty}
          onLeaveRoom={handleLeave}
        />

        <GameBoard
          authoritativeBoard={activeRoom.board}
          sequenceNumber={activeRoom.sequenceNumber}
          currentTurn={activeRoom.currentTurn}
          mySlot={activeSlot}
          isMatchActive={activeRoom.status === 'IN_PROGRESS'}
          pendingMove={activeMove}
          onAnimationComplete={handleAnimationComplete}
          onCellClick={handleCellClick}
        />

        {error && !isBotMode && (
          <div
            role="alert"
            className="w-full max-w-[700px] px-4 py-2.5 rounded-lg bg-red-500/12 border border-red-500/30 text-red-300 text-xs font-medium text-center"
          >
            {error}
          </div>
        )}
      </div>

      <footer className="w-full text-center pt-4">
        <p className="text-xs text-slate-500">
          Developed by <span className="font-semibold text-slate-300">PRAKALP STUDIOS</span>
        </p>
      </footer>

      {showVictoryModal && activeRoom.status === 'FINISHED' && (
        <VictoryModal
          room={activeRoom}
          mySlot={activeSlot}
          isBotMode={isBotMode}
          onToggleReady={setRematchReady}
          onStartRematch={isBotMode ? handleBotRematch : startRematch}
          onLeaveRoom={handleLeave}
        />
      )}
    </main>
  );
}
