import { useState, type FormEvent } from 'react';
import { ArrowRight, Bot, Users, X } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/useMultiplayer';
import type { BotDifficulty, PlayerCount } from '../shared/types';
import { FullscreenButton } from './FullscreenButton';
import { OrbCluster } from './OrbCluster';

interface MainMenuProps {
  connectionStatus: ConnectionStatus;
  error: string | null;
  isBusy: boolean;
  onCreateRoom: (playerName: string, maxPlayers: PlayerCount) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onStartBotMatch: (
    playerName: string,
    maxPlayers: PlayerCount,
    difficulty: BotDifficulty,
  ) => void;
  onClearError: () => void;
}

export function MainMenu({
  connectionStatus,
  error,
  isBusy,
  onCreateRoom,
  onJoinRoom,
  onStartBotMatch,
  onClearError,
}: MainMenuProps) {
  const [playerName, setPlayerName] = useState('');
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [activePanel, setActivePanel] = useState<'main' | 'join' | 'bot'>('main');
  const [roomCode, setRoomCode] = useState('');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('hard');
  const [localError, setLocalError] = useState<string | null>(null);
  const [iconFailed, setIconFailed] = useState(false);

  const isConnected = connectionStatus === 'connected';
  const displayError = localError || error;

  const handleHost = () => {
    setLocalError(null);
    onClearError();
    onCreateRoom(playerName.trim() || 'Player 1', playerCount);
  };

  const handleOpenPanel = (panel: 'main' | 'join' | 'bot') => {
    setLocalError(null);
    onClearError();
    setActivePanel(panel);
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const normalized = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) {
      setLocalError('Room code must be exactly 6 letters or numbers.');
      return;
    }

    onJoinRoom(normalized, playerName.trim() || 'Player');
  };

  const handleBotSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    onStartBotMatch(playerName.trim() || 'You', playerCount, botDifficulty);
  };

  return (
    <div className="arena-backdrop min-h-[100dvh] flex flex-col justify-between px-4 sm:px-6 py-4 sm:py-6">
      {/* Compact Top Bar: Icon beside Name on left, Fullscreen on right */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4 pb-4 border-b border-white/8">
        <div className="flex items-center gap-3 min-w-0">
          {!iconFailed ? (
            <img
              src="/assets/aistudio/image_3b5eaf42.png"
              alt="CHAIN REACTION icon"
              referrerPolicy="no-referrer"
              onError={() => setIconFailed(true)}
              className="w-10 h-10 rounded-xl object-cover border border-white/15 shadow-md shrink-0"
            />
          ) : (
            <span className="w-9 h-9 rounded-xl bg-[#162033] border border-white/15 flex items-center justify-center shrink-0">
              <span className="w-4 h-4 rounded-full orb-red inline-block" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap truncate">
              CHAIN REACTION
            </h1>
            <p className="text-xs text-slate-400 whitespace-nowrap truncate">
              Classic Strategy · 9×6 Arena
            </p>
          </div>
        </div>

        <FullscreenButton showLabel />
      </header>

      {/* Main Content: Balanced 2-Column Desktop Arena Layout */}
      <main className="w-full max-w-5xl mx-auto my-auto py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Column: Match Controls */}
          <section className="lg:col-span-7 bg-[#111827]/90 border border-white/10 rounded-2xl p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.55)] flex flex-col justify-between">
            <div>
              <div className="mb-5">
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Enter the Arena
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Host a private room, join with a 6-character code, or challenge AI bots.
                </p>
              </div>

              {/* Player Name Input */}
              <div className="mb-4">
                <label
                  htmlFor="player-name"
                  className="block text-xs font-semibold text-slate-300 mb-2"
                >
                  Display Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full bg-[#080C14] border border-white/12 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {activePanel === 'main' && (
                <>
                  {/* Player Count Segmented Toggle */}
                  <div className="mb-5">
                    <span className="block text-xs font-semibold text-slate-300 mb-2">
                      Match Size
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#080C14] border border-white/10 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setPlayerCount(2)}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          playerCount === 2
                            ? 'bg-[#1D283A] text-white shadow-sm border border-white/10'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1" aria-hidden="true">
                          <span className="w-2.5 h-2.5 rounded-full orb-red inline-block" />
                          <span className="w-2.5 h-2.5 rounded-full orb-blue inline-block" />
                        </span>
                        2 Players
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayerCount(3)}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          playerCount === 3
                            ? 'bg-[#1D283A] text-white shadow-sm border border-white/10'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1" aria-hidden="true">
                          <span className="w-2.5 h-2.5 rounded-full orb-red inline-block" />
                          <span className="w-2.5 h-2.5 rounded-full orb-blue inline-block" />
                          <span className="w-2.5 h-2.5 rounded-full orb-green inline-block" />
                        </span>
                        3 Players
                      </button>
                    </div>
                  </div>

                  {/* Primary Action Stack */}
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleHost}
                      disabled={!isConnected || isBusy}
                      className="group w-full flex items-center justify-between px-5 py-4 rounded-xl bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 border border-red-400/25 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-lg shadow-red-950/40 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-4 h-4 rounded-full orb-red inline-block" aria-hidden="true" />
                        <span>HOST ONLINE MATCH</span>
                      </span>
                      <span className="text-xs font-medium text-red-100 flex items-center gap-1.5">
                        {playerCount}-Player Room
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenPanel('join')}
                        disabled={!isConnected || isBusy}
                        className="group flex items-center justify-between px-4 py-3.5 rounded-xl bg-[#182234] hover:bg-[#1F2C43] border border-blue-400/20 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-all cursor-pointer whitespace-nowrap"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="w-3.5 h-3.5 rounded-full orb-blue inline-block" aria-hidden="true" />
                          JOIN
                        </span>
                        <span className="text-xs font-medium text-slate-300 flex items-center gap-1">
                          Room Code
                          <Users className="w-3.5 h-3.5 text-blue-400" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPanel('bot')}
                        className="group flex items-center justify-between px-4 py-3.5 rounded-xl bg-[#182234] hover:bg-[#1F2C43] border border-emerald-400/20 text-white font-semibold text-sm transition-all cursor-pointer whitespace-nowrap"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="w-3.5 h-3.5 rounded-full orb-green inline-block" aria-hidden="true" />
                          VS BOT
                        </span>
                        <span className="text-xs font-medium text-slate-300 flex items-center gap-1">
                          {playerCount === 2 ? '1v1 AI' : '3-Way AI'}
                          <Bot className="w-3.5 h-3.5 text-emerald-400" />
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {activePanel === 'join' && (
                <form onSubmit={handleJoinSubmit} className="space-y-4 pt-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Join Private Room</h3>
                    <button
                      type="button"
                      onClick={() => handleOpenPanel('main')}
                      className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                      aria-label="Close join dialog"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="room-code-input"
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      6-Character Room Code
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      maxLength={6}
                      autoFocus
                      value={roomCode}
                      onChange={(e) => {
                        setLocalError(null);
                        onClearError();
                        setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      }}
                      placeholder="e.g. A7K9M2"
                      className="w-full bg-[#080C14] border border-white/15 rounded-xl px-4 py-3.5 text-center font-mono text-2xl font-bold tracking-[0.25em] text-white placeholder:text-slate-600 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-blue-500 transition-colors"
                    />
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenPanel('main')}
                      className="px-4 py-3 rounded-xl bg-[#1A2333] hover:bg-[#222E42] text-slate-300 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={!isConnected || isBusy}
                      className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isBusy ? 'Joining...' : 'Join Match'}
                    </button>
                  </div>
                </form>
              )}

              {activePanel === 'bot' && (
                <form onSubmit={handleBotSubmit} className="space-y-4 pt-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Play VS Bot</h3>
                    <button
                      type="button"
                      onClick={() => handleOpenPanel('main')}
                      className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                      aria-label="Close bot setup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-400 mb-1.5">
                      Players
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#080C14] border border-white/10 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setPlayerCount(2)}
                        className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          playerCount === 2
                            ? 'bg-[#1D283A] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        2 Players (1 Bot)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayerCount(3)}
                        className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          playerCount === 3
                            ? 'bg-[#1D283A] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        3 Players (2 Bots)
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-400 mb-1.5">
                      Bot Difficulty
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#080C14] border border-white/10 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setBotDifficulty('normal')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          botDifficulty === 'normal'
                            ? 'bg-[#1D283A] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        onClick={() => setBotDifficulty('hard')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          botDifficulty === 'hard'
                            ? 'bg-[#1D283A] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Hard
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenPanel('main')}
                      className="px-4 py-3 rounded-xl bg-[#1A2333] hover:bg-[#222E42] text-slate-300 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Start VS Bot
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div>
              {displayError && (
                <div
                  role="alert"
                  className="mt-4 px-4 py-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-300 text-xs font-medium"
                >
                  {displayError}
                </div>
              )}

              {!isConnected && activePanel !== 'bot' && (
                <p className="mt-4 text-center text-xs text-amber-400">
                  Connecting to multiplayer server...
                </p>
              )}
            </div>
          </section>

          {/* Right Column: Tactical Board Preview & Critical Mass Rules */}
          <aside className="lg:col-span-5 bg-[#111827]/75 border border-white/10 rounded-2xl p-5 sm:p-7 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight">
                How Chain Reaction Works
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Every cell explodes when its orb count equals its orthogonal neighbours, capturing
                adjacent enemy cells in cascading waves.
              </p>

              {/* Visual 3-Cell Critical Mass Showcase */}
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="bg-[#0B101B] border border-white/8 rounded-xl p-3 text-center">
                  <div className="w-14 h-14 mx-auto rounded-lg bg-[#1D1620] border border-red-500/35 shadow-inner p-1">
                    <OrbCluster owner={1} count={1} criticalMass={2} />
                  </div>
                  <p className="mt-2.5 text-xs font-bold text-white">Corner</p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Explodes at 2
                  </p>
                </div>

                <div className="bg-[#0B101B] border border-white/8 rounded-xl p-3 text-center">
                  <div className="w-14 h-14 mx-auto rounded-lg bg-[#141D2E] border border-blue-500/35 shadow-inner p-1">
                    <OrbCluster owner={2} count={2} criticalMass={3} />
                  </div>
                  <p className="mt-2.5 text-xs font-bold text-white">Edge</p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Explodes at 3
                  </p>
                </div>

                <div className="bg-[#0B101B] border border-white/8 rounded-xl p-3 text-center">
                  <div className="w-14 h-14 mx-auto rounded-lg bg-[#12221E] border border-emerald-500/35 shadow-inner p-1">
                    <OrbCluster owner={3} count={3} criticalMass={4} />
                  </div>
                  <p className="mt-2.5 text-xs font-bold text-white">Interior</p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Explodes at 4
                  </p>
                </div>
              </div>
            </div>

            {/* Key Rules List */}
            <div className="mt-6 pt-5 border-t border-white/8 space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <p>
                <span className="font-semibold text-white">1. Place Orbs:</span> Tap any empty
                cell or a cell you already own.
              </p>
              <p>
                <span className="font-semibold text-white">2. Trigger Cascades:</span> Unstable
                cells burst Up, Down, Left, and Right, converting rival cells.
              </p>
              <p>
                <span className="font-semibold text-white">3. Last Standing:</span> Eliminate every
                opponent orb from the 9×6 grid to claim victory.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* Studio Footer Credit */}
      <footer className="w-full max-w-5xl mx-auto text-center pt-3">
        <p className="text-xs text-slate-500">
          Developed by <span className="font-semibold text-slate-300">PRAKALP STUDIOS</span>
        </p>
      </footer>
    </div>
  );
}
