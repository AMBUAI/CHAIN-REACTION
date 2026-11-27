import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  cloneBoard,
  getCriticalMass,
} from '../shared/engine';
import {
  BOARD_COLS,
  BOARD_ROWS,
  type BoardGrid,
  type Coord,
  type MoveResolution,
  type PlayerSlot,
} from '../shared/types';
import { soundEngine } from '../utils/sound';
import { OrbCluster } from './OrbCluster';

interface FlyingOrbItem {
  id: string;
  from: Coord;
  to: Coord;
  player: PlayerSlot;
}

interface GameBoardProps {
  authoritativeBoard: BoardGrid;
  sequenceNumber: number;
  currentTurn: PlayerSlot;
  mySlot: PlayerSlot;
  isMatchActive: boolean;
  pendingMove: MoveResolution | null;
  onAnimationComplete: (sequenceNumber: number) => void;
  onCellClick: (row: number, col: number) => void;
}

function getOwnerName(owner: 0 | PlayerSlot): string {
  if (owner === 1) return 'Red';
  if (owner === 2) return 'Blue';
  if (owner === 3) return 'Green';
  return 'Empty';
}

function getOrbClass(player: PlayerSlot): string {
  if (player === 1) return 'orb-red';
  if (player === 2) return 'orb-blue';
  return 'orb-green';
}

export function GameBoard({
  authoritativeBoard,
  currentTurn,
  mySlot,
  isMatchActive,
  pendingMove,
  onAnimationComplete,
  onCellClick,
}: GameBoardProps) {
  const [displayBoard, setDisplayBoard] = useState<BoardGrid>(() =>
    cloneBoard(authoritativeBoard),
  );
  const [isAnimating, setIsAnimating] = useState(false);
  const [placedCellKey, setPlacedCellKey] = useState<string | null>(null);
  const [swellingCells, setSwellingCells] = useState<Set<string>>(new Set());
  const [explodingRings, setExplodingRings] = useState<Array<{ key: string; player: PlayerSlot }>>([]);
  const [flyingOrbs, setFlyingOrbs] = useState<FlyingOrbItem[]>([]);
  const [convertedCells, setConvertedCells] = useState<Set<string>>(new Set());

  const gridRef = useRef<HTMLDivElement | null>(null);
  const [gridRect, setGridRect] = useState<{ width: number; height: number }>({
    width: 540,
    height: 360,
  });

  const activeSequenceRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    const updateSize = () => {
      if (gridRef.current) {
        const rect = gridRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setGridRect({ width: rect.width, height: rect.height });
        }
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Sync directly to authoritative board when not animating a move (also resets on rematch)
  useEffect(() => {
    if (!pendingMove && !isAnimating) {
      activeSequenceRef.current = null;
      setDisplayBoard(cloneBoard(authoritativeBoard));
    }
  }, [authoritativeBoard, pendingMove, isAnimating]);

  useEffect(() => {
    if (!pendingMove) return;

    if (activeSequenceRef.current === pendingMove.sequenceNumber) return;
    activeSequenceRef.current = pendingMove.sequenceNumber;

    clearAllTimers();
    setIsAnimating(true);
    setSwellingCells(new Set());
    setExplodingRings([]);
    setFlyingOrbs([]);
    setConvertedCells(new Set());

    const placeKey = `${pendingMove.placedAt.row}-${pendingMove.placedAt.col}`;
    setDisplayBoard(cloneBoard(pendingMove.boardAfterPlace));
    setPlacedCellKey(placeKey);
    soundEngine.playPlace(pendingMove.player);

    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    if (pendingMove.waves.length === 0) {
      schedule(190, () => {
        setPlacedCellKey(null);
        setDisplayBoard(cloneBoard(pendingMove.finalBoard));
        setIsAnimating(false);
        onAnimationComplete(pendingMove.sequenceNumber);
      });
      return;
    }

    let cursorMs = 170;

    pendingMove.waves.forEach((wave, idx) => {
      const waveStart = cursorMs;

      schedule(waveStart, () => {
        setPlacedCellKey(null);
        const swellSet = new Set<string>();
        for (const exp of wave.explosions) {
          swellSet.add(`${exp.from.row}-${exp.from.col}`);
        }
        setSwellingCells(swellSet);
      });

      const burstAt = waveStart + 95;
      schedule(burstAt, () => {
        setSwellingCells(new Set());
        soundEngine.playExplosion(wave.waveIndex);

        const rings: Array<{ key: string; player: PlayerSlot }> = [];
        const flights: FlyingOrbItem[] = [];

        for (const exp of wave.explosions) {
          rings.push({
            key: `${exp.from.row}-${exp.from.col}`,
            player: exp.player,
          });
          for (const target of exp.targets) {
            flights.push({
              id: `${idx}-${exp.from.row}-${exp.from.col}-${target.to.row}-${target.to.col}`,
              from: exp.from,
              to: target.to,
              player: exp.player,
            });
          }
        }

        setExplodingRings(rings);
        setFlyingOrbs(flights);

        setDisplayBoard((prev) => {
          const next = cloneBoard(prev);
          for (const exp of wave.explosions) {
            const cm = getCriticalMass(exp.from.row, exp.from.col);
            const cell = next[exp.from.row][exp.from.col];
            cell.count = Math.max(0, cell.count - cm);
            if (cell.count === 0) cell.owner = 0;
          }
          return next;
        });
      });

      const landAt = burstAt + 165;
      schedule(landAt, () => {
        setExplodingRings([]);
        setFlyingOrbs([]);
        setDisplayBoard(cloneBoard(wave.boardAfterWave));

        const convSet = new Set<string>();
        for (const exp of wave.explosions) {
          for (const target of exp.targets) {
            if (target.convertedOpponent) {
              convSet.add(`${target.to.row}-${target.to.col}`);
            }
          }
        }
        setConvertedCells(convSet);
      });

      cursorMs = landAt + 65;
    });

    schedule(cursorMs + 60, () => {
      setConvertedCells(new Set());
      setSwellingCells(new Set());
      setExplodingRings([]);
      setFlyingOrbs([]);
      setDisplayBoard(cloneBoard(pendingMove.finalBoard));
      setIsAnimating(false);
      onAnimationComplete(pendingMove.sequenceNumber);
    });

    return () => {
      clearAllTimers();
    };
  }, [pendingMove, onAnimationComplete]);

  const isMyTurn = isMatchActive && currentTurn === mySlot && !isAnimating;
  const activeBorderClass =
    currentTurn === 1
      ? 'border-red-500/35'
      : currentTurn === 2
        ? 'border-blue-500/35'
        : 'border-emerald-500/35';

  const cellStepX = gridRect.width / BOARD_COLS;
  const cellStepY = gridRect.height / BOARD_ROWS;

  return (
    <div className="w-full max-w-[700px] mx-auto">
      <div
        className={`relative bg-[#101725]/95 p-2.5 sm:p-4 rounded-2xl border ${activeBorderClass} shadow-[0_24px_70px_rgba(0,0,0,0.72)] ring-1 ring-white/5 transition-colors duration-200`}
      >
        <div
          ref={gridRef}
          data-testid="game-board"
          role="grid"
          aria-label="9 by 6 Chain Reaction board"
          className="relative grid grid-cols-9 gap-1 sm:gap-1.5"
        >
          {displayBoard.map((rowCells, r) =>
            rowCells.map((cell, c) => {
              const key = `${r}-${c}`;
              const cm = getCriticalMass(r, c);
              const isOwnOrEmpty = cell.owner === 0 || cell.owner === mySlot;
              const canPlayHere = isMyTurn && isOwnOrEmpty;
              const isOpponentCell = cell.owner !== 0 && cell.owner !== mySlot;

              const explodingRing = explodingRings.find((ring) => ring.key === key);

              const cellSurfaceClass =
                cell.owner === 1
                  ? 'bg-[#21151E] border-red-500/35 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]'
                  : cell.owner === 2
                    ? 'bg-[#141E33] border-blue-500/35 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]'
                    : cell.owner === 3
                      ? 'bg-[#112620] border-emerald-500/35 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]'
                      : 'bg-[#182235] border-[#29364E] shadow-[inset_0_2px_5px_rgba(0,0,0,0.4)]';

              const hoverClass = canPlayHere
                ? mySlot === 1
                  ? 'hover:bg-[#241B26] hover:border-red-400/60 cursor-pointer active:scale-95'
                  : mySlot === 2
                    ? 'hover:bg-[#1A253B] hover:border-blue-400/60 cursor-pointer active:scale-95'
                    : 'hover:bg-[#172B25] hover:border-emerald-400/60 cursor-pointer active:scale-95'
                : isOpponentCell
                  ? 'cursor-not-allowed'
                  : 'cursor-default';

              return (
                <button
                  key={key}
                  type="button"
                  data-testid={`cell-${r}-${c}`}
                  data-owner={cell.owner}
                  data-count={cell.count}
                  disabled={!canPlayHere}
                  onClick={() => canPlayHere && onCellClick(r, c)}
                  aria-label={`Row ${r + 1} Column ${c + 1}, ${
                    cell.owner === 0
                      ? 'empty'
                      : `${getOwnerName(cell.owner)} ${cell.count} ${
                          cell.count === 1 ? 'orb' : 'orbs'
                        }`
                  }`}
                  className={`relative aspect-square w-full rounded-md sm:rounded-lg border transition-all duration-150 select-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${cellSurfaceClass} ${hoverClass}`}
                >
                  <OrbCluster
                    owner={cell.owner}
                    count={cell.count}
                    criticalMass={cm}
                    isNewPlacement={placedCellKey === key}
                    isSwelling={swellingCells.has(key)}
                    isConverted={convertedCells.has(key)}
                  />

                  {explodingRing && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-1 rounded-full border-2 animate-explosion-ring ${
                        explodingRing.player === 1
                          ? 'border-red-400/80'
                          : explodingRing.player === 2
                            ? 'border-blue-400/80'
                            : 'border-emerald-400/80'
                      }`}
                    />
                  )}
                </button>
              );
            }),
          )}

          {/* Flying Orbs Overlay Layer */}
          {flyingOrbs.length > 0 && (
            <div className="pointer-events-none absolute inset-0 overflow-visible z-20">
              {flyingOrbs.map((item) => {
                const startLeftPct = ((item.from.col + 0.5) / BOARD_COLS) * 100;
                const startTopPct = ((item.from.row + 0.5) / BOARD_ROWS) * 100;
                const dx = (item.to.col - item.from.col) * cellStepX;
                const dy = (item.to.row - item.from.row) * cellStepY;
                const orbSize = Math.max(12, Math.min(24, Math.round(cellStepX * 0.36)));

                const travelStyle = {
                  left: `${startLeftPct}%`,
                  top: `${startTopPct}%`,
                  width: `${orbSize}px`,
                  height: `${orbSize}px`,
                  marginLeft: `-${orbSize / 2}px`,
                  marginTop: `-${orbSize / 2}px`,
                  '--travel-x': `${dx}px`,
                  '--travel-y': `${dy}px`,
                } as CSSProperties;

                return (
                  <span
                    key={item.id}
                    style={travelStyle}
                    className={`absolute rounded-full animate-orb-travel ${getOrbClass(item.player)}`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
