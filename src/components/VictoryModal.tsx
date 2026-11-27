import { CheckCircle2, Clock, LogOut, RotateCcw, Trophy } from 'lucide-react';
import { getActiveSlots, getPlayerColor } from '../shared/engine';
import type { PlayerSlot, PublicRoomState } from '../shared/types';

interface VictoryModalProps {
  room: PublicRoomState;
  mySlot: PlayerSlot;
  isBotMode?: boolean;
  onToggleReady: (ready: boolean) => void;
  onStartRematch: () => void;
  onLeaveRoom: () => void;
}

export function VictoryModal({
  room,
  mySlot,
  isBotMode = false,
  onToggleReady,
  onStartRematch,
  onLeaveRoom,
}: VictoryModalProps) {
  if (room.status !== 'FINISHED' || !room.winner) return null;

  const slots = getActiveSlots(room.maxPlayers);
  const winnerPlayer = room.players[room.winner];
  const winnerColor = getPlayerColor(room.winner);
  const p1 = room.players[1];
  const didIWin = room.winner === mySlot;
  const isHost = mySlot === 1;
  const myPlayer = room.players[mySlot];
  const amIReady = Boolean(myPlayer?.rematchReady);
  const allReady = slots.every((s) => Boolean(room.players[s]?.rematchReady));

  const winnerOrbClass =
    room.winner === 1 ? 'orb-red' : room.winner === 2 ? 'orb-blue' : 'orb-green';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-heading"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-md bg-[#131A26] border border-white/12 rounded-xl p-6 sm:p-7 shadow-2xl animate-victory-rise">
        {/* Victory Header & Emblem */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center relative mb-4 animate-victory-float">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center ${winnerOrbClass}`}
            >
              <Trophy className="w-7 h-7 text-white drop-shadow" />
            </div>
          </div>

          <p className="text-xs font-bold tracking-[0.2em] text-amber-400">
            WINNER!
          </p>
          <h2
            id="victory-heading"
            className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-white tracking-tight"
          >
            {winnerPlayer?.name ?? `Player ${room.winner}`}
          </h2>
          <p className="mt-1 text-sm font-semibold text-slate-300">
            Player {room.winner} · {winnerColor}
          </p>

          <p
            className={`mt-3 text-sm px-4 py-2 rounded-lg border ${
              didIWin
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-slate-800/70 border-white/8 text-slate-300'
            }`}
          >
            {didIWin
              ? 'Victory! You eliminated all opponent orbs.'
              : `Defeated — ${winnerPlayer?.name ?? `Player ${room.winner}`} claimed the board.`}
          </p>
        </div>

        {/* Rematch Readiness Status (Online Multiplayer) */}
        {!isBotMode && (
          <div className="mt-6 pt-5 border-t border-white/8">
            <p className="text-xs font-semibold text-slate-400 mb-3">
              Rematch Readiness · Room {room.roomCode}
            </p>

            <div className="space-y-2">
              {slots.map((slot) => {
                const p = room.players[slot];
                if (!p) return null;
                const orbClass =
                  slot === 1 ? 'orb-red' : slot === 2 ? 'orb-blue' : 'orb-green';

                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#0B0F17] border border-white/8"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-full shrink-0 ${orbClass}`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-white truncate">
                        {p.name}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0">
                        {slot === 1 ? 'Host' : `Player ${slot}`}
                      </span>
                    </div>
                    {p.rematchReady ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400 shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        Waiting
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 space-y-2.5">
          {isBotMode ? (
            <button
              type="button"
              onClick={onStartRematch}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              PLAY AGAIN
            </button>
          ) : !amIReady ? (
            <button
              type="button"
              onClick={() => onToggleReady(true)}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              PLAY AGAIN
            </button>
          ) : isHost ? (
            allReady ? (
              <button
                type="button"
                onClick={onStartRematch}
                className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                START REMATCH
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleReady(false)}
                className="w-full py-3 px-5 rounded-lg bg-[#1A2333] hover:bg-[#232F44] border border-white/10 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Ready — Waiting for players (Cancel)
              </button>
            )
          ) : (
            <div className="w-full py-3 px-4 rounded-lg bg-[#0B0F17] border border-white/8 text-center text-sm text-slate-300 font-medium">
              {allReady
                ? `All players ready — Waiting for ${p1?.name ?? 'host'} to start rematch...`
                : 'You are ready — Waiting for other players...'}
            </div>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-transparent hover:bg-white/5 text-slate-400 hover:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isBotMode ? 'Back to Menu' : 'Leave Room'}
          </button>
        </div>
      </div>
    </div>
  );
}
