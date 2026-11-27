import { useState } from 'react';
import { Check, Copy, LogOut, Volume2, VolumeX, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/useMultiplayer';
import { getActiveSlots, getPlayerColor } from '../shared/engine';
import type { BotDifficulty, PlayerSlot, PublicRoomState } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { FullscreenButton } from './FullscreenButton';

interface GameHeaderProps {
  room: PublicRoomState;
  mySlot: PlayerSlot;
  connectionStatus: ConnectionStatus;
  isResolvingMove: boolean;
  isBotMode?: boolean;
  botDifficulty?: BotDifficulty;
  onLeaveRoom: () => void;
}

export function GameHeader({
  room,
  mySlot,
  connectionStatus,
  isResolvingMove,
  isBotMode = false,
  botDifficulty = 'hard',
  onLeaveRoom,
}: GameHeaderProps) {
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [volume, setVolume] = useState(() => soundEngine.getVolume());

  const slots = getActiveSlots(room.maxPlayers);
  const activePlayer = room.players[room.currentTurn];
  const isMyTurn = room.status === 'IN_PROGRESS' && room.currentTurn === mySlot;
  const disconnectedOpponents = isBotMode
    ? []
    : slots
        .filter((s) => s !== mySlot)
        .map((s) => room.players[s])
        .filter((p): p is NonNullable<typeof p> => Boolean(p && !p.connected));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard denial
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    soundEngine.setVolume(val);
    if (val > 0 && muted) {
      setMuted(false);
      soundEngine.setMuted(false);
    }
  };

  const gridColsClass = room.maxPlayers === 3 ? 'grid-cols-3' : 'grid-cols-2';

  return (
    <div className="w-full max-w-[700px] mx-auto space-y-3">
      {/* Compact Top Control Bar */}
      <header className="flex items-center justify-between gap-2 sm:gap-3 px-1">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <img
            src="/assets/aistudio/image_3b5eaf42.png"
            alt="CHAIN REACTION icon"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover border border-white/15 shrink-0"
          />
          <span className="text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            CHAIN REACTION
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          {isBotMode ? (
            <span className="text-xs font-semibold text-slate-300 whitespace-nowrap shrink-0">
              VS Bot · {botDifficulty === 'hard' ? 'Hard' : 'Normal'}
            </span>
          ) : (
            <button
              type="button"
              onClick={handleCopy}
              title="Copy room code"
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="tabular-nums">{room.roomCode}</span>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-[#131A26] border border-white/10 rounded-lg px-2 py-1">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
              className="p-1 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              aria-label="Audio volume"
              className="hidden sm:block w-16 accent-blue-500 cursor-pointer"
            />
          </div>

          <FullscreenButton />

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A26] hover:bg-[#1D2738] border border-white/10 text-slate-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isBotMode ? 'Menu' : 'Leave'}</span>
          </button>
        </div>
      </header>

      {/* Connection Warnings (Online Multiplayer) */}
      {!isBotMode && connectionStatus !== 'connected' && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-500/12 border border-amber-500/30 text-amber-300 text-xs font-medium"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          Connection lost — reconnecting automatically while preserving your match...
        </div>
      )}

      {!isBotMode && connectionStatus === 'connected' && disconnectedOpponents.length > 0 && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-500/12 border border-amber-500/30 text-amber-300 text-xs font-medium"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          {disconnectedOpponents.map((p) => p.name).join(', ')} disconnected — match preserved
          while waiting for reconnection.
        </div>
      )}

      {/* Player Score Strip */}
      <div className={`grid ${gridColsClass} gap-2 sm:gap-3`}>
        {slots.map((slot) => {
          const player = room.players[slot];
          const color = getPlayerColor(slot);
          const isTurn = room.currentTurn === slot && room.status === 'IN_PROGRESS';
          const isEliminated = room.eliminated[slot];
          const orbClass =
            slot === 1 ? 'orb-red' : slot === 2 ? 'orb-blue' : 'orb-green';

          const activeCardClass =
            slot === 1
              ? 'bg-[#1F151C] border-red-500/50'
              : slot === 2
                ? 'bg-[#141E30] border-blue-500/50'
                : 'bg-[#11241F] border-emerald-500/50';

          return (
            <div
              key={slot}
              className={`flex items-center justify-between gap-2 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-xl border transition-colors ${
                isEliminated
                  ? 'bg-[#0F141D] border-white/5 opacity-55'
                  : isTurn
                    ? activeCardClass
                    : 'bg-[#131A26] border-white/8'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full shrink-0 ${orbClass}`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                      {player?.name ?? `Player ${slot}`}
                    </span>
                    {mySlot === slot && (
                      <span className="text-[10px] sm:text-[11px] text-slate-400 shrink-0">
                        (You)
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap truncate">
                    {isEliminated
                      ? 'Eliminated'
                      : `P${slot} · ${color}`}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span
                  data-testid={`p${slot}-orb-count`}
                  className="font-mono text-sm sm:text-lg font-bold text-white tabular-nums"
                >
                  {room.orbCounts[slot]}
                </span>
                <p className="text-[10px] text-slate-400">orbs</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Clear Current Turn Banner */}
      <div
        data-testid="turn-banner"
        className="flex items-center justify-center gap-2.5 py-2 px-4 rounded-lg bg-[#131A26] border border-white/8 text-xs sm:text-sm font-semibold"
      >
        <span
          className={`w-3 h-3 rounded-full shrink-0 ${
            room.currentTurn === 1
              ? 'orb-red'
              : room.currentTurn === 2
                ? 'orb-blue'
                : 'orb-green'
          }`}
          aria-hidden="true"
        />
        {room.status === 'FINISHED' ? (
          <span className="text-amber-300">
            Match Complete · Winner: {room.players[room.winner ?? 1]?.name} (
            {getPlayerColor(room.winner ?? 1)})
          </span>
        ) : isResolvingMove ? (
          <span className="text-slate-200">Chain reaction resolving...</span>
        ) : isMyTurn ? (
          <span className="text-white">
            Your Turn · Place a {getPlayerColor(mySlot)} orb
          </span>
        ) : activePlayer?.isBot ? (
          <span className="text-slate-300">
            {activePlayer.name} ({getPlayerColor(room.currentTurn)}) is thinking...
          </span>
        ) : (
          <span className="text-slate-300">
            {activePlayer?.name ?? `Player ${room.currentTurn}`}’s Turn ·{' '}
            {getPlayerColor(room.currentTurn)}
          </span>
        )}
      </div>
    </div>
  );
}
