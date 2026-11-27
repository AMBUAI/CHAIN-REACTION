import { useState } from 'react';
import { Check, Copy, LogOut, Play, Wifi, WifiOff } from 'lucide-react';
import { getActiveSlots, getPlayerColor } from '../shared/engine';
import type { PlayerSlot, PublicRoomState } from '../shared/types';
import { FullscreenButton } from './FullscreenButton';

interface LobbyViewProps {
  room: PublicRoomState;
  playerSlot: PlayerSlot;
  error: string | null;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export function LobbyView({
  room,
  playerSlot,
  error,
  onStartGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false);

  const slots = getActiveSlots(room.maxPlayers);
  const p1 = room.players[1];
  const isHost = playerSlot === 1;
  const allJoined = slots.every((s) => Boolean(room.players[s]));
  const allConnected = slots.every((s) => Boolean(room.players[s]?.connected));

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard permission unavailable
    }
  };

  return (
    <div className="arena-backdrop min-h-[100dvh] flex flex-col justify-between px-4 sm:px-6 py-5 sm:py-6">
      <div className="w-full max-w-lg mx-auto my-auto bg-[#111827]/90 border border-white/10 rounded-2xl p-6 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-5 border-b border-white/8">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/image_3b5eaf42.png"
              alt="CHAIN REACTION icon"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                Multiplayer Lobby
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                {room.maxPlayers}-Player Match · 9×6 Board
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <FullscreenButton />
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2333] hover:bg-[#232F44] text-slate-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>

        {/* Room Code */}
        <div className="py-6 border-b border-white/8 text-center">
          <p className="text-xs font-medium text-slate-400 mb-2">Room Code</p>
          <div className="inline-flex items-center gap-3 bg-[#0B0F17] border border-white/12 rounded-xl px-5 py-3">
            <span
              data-testid="lobby-room-code"
              className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.22em] text-white tabular-nums"
            >
              {room.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2333] hover:bg-[#243045] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-2.5">
            Share this 6-character code with {room.maxPlayers === 3 ? 'your two opponents' : 'your opponent'} to join.
          </p>
        </div>

        {/* Players List */}
        <div className="py-6 space-y-3">
          {slots.map((slot) => {
            const player = room.players[slot];
            const color = getPlayerColor(slot);
            const orbClass =
              slot === 1 ? 'orb-red' : slot === 2 ? 'orb-blue' : 'orb-green';

            return (
              <div
                key={slot}
                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-lg bg-[#0B0F17] border border-white/8"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-full shrink-0 ${
                      player ? orbClass : 'bg-slate-800 border border-slate-700'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    {player ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {player.name}
                          </span>
                          {playerSlot === slot && (
                            <span className="text-xs text-slate-400">(You)</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {player.isHost ? 'Host · ' : ''}Player {slot} · {color}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-slate-300">
                          Waiting for Player {slot} to join...
                        </p>
                        <p className="text-xs text-slate-500">
                          Player {slot} · {color}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                  {!player ? (
                    <span className="text-slate-500">Open</span>
                  ) : player.connected ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <Wifi className="w-3.5 h-3.5" />
                      Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-400">
                      <WifiOff className="w-3.5 h-3.5" />
                      Reconnecting
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-500/12 border border-red-500/30 text-red-300 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {/* Start Control */}
        <div className="pt-2">
          {isHost ? (
            <button
              type="button"
              onClick={onStartGame}
              disabled={!allJoined || !allConnected}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              {allJoined
                ? allConnected
                  ? 'START GAME'
                  : 'Waiting for players to reconnect...'
                : `Waiting for ${room.maxPlayers} players to join...`}
            </button>
          ) : (
            <div className="w-full py-3 px-4 rounded-lg bg-[#0B0F17] border border-white/8 text-center text-sm text-slate-300 font-medium">
              Waiting for host ({p1?.name ?? 'Player 1'}) to start the match...
            </div>
          )}
        </div>
      </div>

      <footer className="w-full max-w-lg mx-auto text-center pt-4">
        <p className="text-xs text-slate-500">
          Developed by <span className="font-semibold text-slate-300">PRAKALP STUDIOS</span>
        </p>
      </footer>
    </div>
  );
}
