import {
  countPlayerOrbs,
  getActiveSlots,
  getCriticalMass,
  getOrthogonalNeighbors,
  resolveMove,
} from './engine.ts';
import {
  BOARD_COLS,
  BOARD_ROWS,
  type BoardGrid,
  type BotDifficulty,
  type Coord,
  type PlayerCount,
  type PlayerFlags,
  type PlayerSlot,
} from './types.ts';

function scoreBoardForBot(
  board: BoardGrid,
  botSlot: PlayerSlot,
  maxPlayers: PlayerCount,
): number {
  const counts = countPlayerOrbs(board);
  const myOrbs = counts[botSlot];
  const slots = getActiveSlots(maxPlayers);
  const enemyOrbs = slots
    .filter((s) => s !== botSlot)
    .reduce((acc, s) => acc + counts[s], 0);

  let score = (myOrbs - enemyOrbs) * 3.0;

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (cell.owner === 0) continue;

      const cm = getCriticalMass(r, c);
      const isCorner = cm === 2;
      const isEdge = cm === 3;
      const positionalWeight = isCorner ? 3.2 : isEdge ? 2.0 : 1.0;

      const neighbors = getOrthogonalNeighbors(r, c);
      let enemyVolatileNeighbor = false;
      let friendlyVolatileNeighbor = false;

      for (const n of neighbors) {
        const nc = board[n.row][n.col];
        if (nc.owner === 0) continue;
        const nCm = getCriticalMass(n.row, n.col);
        if (nc.count === nCm - 1) {
          if (nc.owner === cell.owner) {
            friendlyVolatileNeighbor = true;
          } else {
            enemyVolatileNeighbor = true;
          }
        }
      }

      if (cell.owner === botSlot) {
        score += positionalWeight * cell.count;
        if (cell.count === cm - 1) {
          // Near-critical cell is strong if no enemy neighbor is primed to steal it
          score += enemyVolatileNeighbor ? -5.5 : 3.5;
        } else if (enemyVolatileNeighbor) {
          score -= 2.8 * cell.count;
        }
        if (friendlyVolatileNeighbor) {
          score += 1.4;
        }
      } else {
        score -= positionalWeight * cell.count;
        if (cell.count === cm - 1) {
          score -= 2.2;
        }
      }
    }
  }

  return score;
}

export function chooseBotMove(
  board: BoardGrid,
  botSlot: PlayerSlot,
  hasPlaced: PlayerFlags,
  eliminated: PlayerFlags,
  maxPlayers: PlayerCount,
  difficulty: BotDifficulty = 'hard',
): Coord | null {
  const candidates: Array<{ coord: Coord; score: number }> = [];
  const slots = getActiveSlots(maxPlayers);

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (cell.owner !== 0 && cell.owner !== botSlot) continue;

      const sim = resolveMove(
        board,
        r,
        c,
        botSlot,
        hasPlaced,
        0,
        maxPlayers,
        eliminated,
      );

      if (sim.winner === botSlot) {
        return { row: r, col: c };
      }

      let score = scoreBoardForBot(sim.finalBoard, botSlot, maxPlayers);

      // Reward eliminating an opponent in 3-player matches
      for (const s of slots) {
        if (s !== botSlot && !eliminated[s] && sim.eliminated[s]) {
          score += 65;
        }
      }

      // Slight reward for triggering multi-wave captures
      if (sim.waves.length > 0) {
        score += Math.min(sim.waves.length * 1.6, 8);
      }

      // Small random tiebreaker so games stay varied
      const noise = difficulty === 'normal' ? Math.random() * 6 : Math.random() * 0.35;
      candidates.push({ coord: { row: r, col: c }, score: score + noise });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);

  if (difficulty === 'normal' && candidates.length > 2) {
    const poolSize = Math.min(3, candidates.length);
    const pick = Math.floor(Math.random() * poolSize);
    return candidates[pick].coord;
  }

  return candidates[0].coord;
}
