import {
  BOARD_COLS,
  BOARD_ROWS,
  type BoardGrid,
  type Coord,
  type ExplosionEvent,
  type MoveResolution,
  type PlayerColor,
  type PlayerCount,
  type PlayerCounts,
  type PlayerFlags,
  type PlayerSlot,
  type ReactionWave,
} from './types.ts';

export function getPlayerColor(slot: PlayerSlot): PlayerColor {
  if (slot === 1) return 'RED';
  if (slot === 2) return 'BLUE';
  return 'GREEN';
}

export function getActiveSlots(maxPlayers: PlayerCount): PlayerSlot[] {
  return maxPlayers === 3 ? [1, 2, 3] : [1, 2];
}

export function createEmptyBoard(): BoardGrid {
  const grid: BoardGrid = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const row = [];
    for (let c = 0; c < BOARD_COLS; c++) {
      row.push({ owner: 0 as const, count: 0 });
    }
    grid.push(row);
  }
  return grid;
}

export function cloneBoard(board: BoardGrid): BoardGrid {
  return board.map((row) => row.map((cell) => ({ owner: cell.owner, count: cell.count })));
}

export function isValidCoord(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < BOARD_ROWS &&
    col >= 0 &&
    col < BOARD_COLS
  );
}

/**
 * Orthogonal neighbours only (Up, Down, Left, Right).
 * No diagonal neighbours.
 */
export function getOrthogonalNeighbors(row: number, col: number): Coord[] {
  const neighbors: Coord[] = [];
  if (row > 0) neighbors.push({ row: row - 1, col });
  if (row < BOARD_ROWS - 1) neighbors.push({ row: row + 1, col });
  if (col > 0) neighbors.push({ row, col: col - 1 });
  if (col < BOARD_COLS - 1) neighbors.push({ row, col: col + 1 });
  return neighbors;
}

/**
 * Classic Chain Reaction critical mass:
 * - Corner cell: 2 orbs
 * - Edge cell (not corner): 3 orbs
 * - Interior cell: 4 orbs
 */
export function getCriticalMass(row: number, col: number): number {
  let neighbors = 4;
  if (row === 0 || row === BOARD_ROWS - 1) neighbors -= 1;
  if (col === 0 || col === BOARD_COLS - 1) neighbors -= 1;
  return neighbors;
}

export function countPlayerOrbs(board: BoardGrid): PlayerCounts {
  let p1 = 0;
  let p2 = 0;
  let p3 = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (cell.owner === 1) p1 += cell.count;
      else if (cell.owner === 2) p2 += cell.count;
      else if (cell.owner === 3) p3 += cell.count;
    }
  }
  return { 1: p1, 2: p2, 3: p3 };
}

export function validateMove(
  board: BoardGrid,
  row: number,
  col: number,
  player: PlayerSlot,
): { valid: true } | { valid: false; reason: string } {
  if (!isValidCoord(row, col)) {
    return { valid: false, reason: 'Selected cell is outside the 9×6 board.' };
  }
  const cell = board[row][col];
  if (cell.owner !== 0 && cell.owner !== player) {
    return { valid: false, reason: 'Cannot place an orb in an opponent-owned cell.' };
  }
  return { valid: true };
}

function evaluateAliveAndWinner(
  board: BoardGrid,
  hasPlaced: PlayerFlags,
  priorEliminated: PlayerFlags,
  maxPlayers: PlayerCount,
): { eliminated: PlayerFlags; winner: PlayerSlot | null } {
  const slots = getActiveSlots(maxPlayers);
  const counts = countPlayerOrbs(board);
  const allPlaced = slots.every((s) => hasPlaced[s]);

  const eliminated: PlayerFlags = { ...priorEliminated };
  for (const s of slots) {
    if (hasPlaced[s] && counts[s] === 0) {
      eliminated[s] = true;
    }
  }

  if (!allPlaced) {
    return { eliminated, winner: null };
  }

  const survivors = slots.filter((s) => !eliminated[s] && counts[s] > 0);
  if (survivors.length === 1) {
    return { eliminated, winner: survivors[0] };
  }

  return { eliminated, winner: null };
}

function getNextActiveTurn(
  current: PlayerSlot,
  eliminated: PlayerFlags,
  maxPlayers: PlayerCount,
): PlayerSlot {
  const slots = getActiveSlots(maxPlayers);
  const startIdx = slots.indexOf(current);
  for (let offset = 1; offset <= slots.length; offset++) {
    const candidate = slots[(startIdx + offset) % slots.length];
    if (!eliminated[candidate]) {
      return candidate;
    }
  }
  return current;
}

/**
 * Executes a validated move deterministically on the board,
 * supporting 2 or 3 players with elimination tracking and turn skipping.
 */
export function resolveMove(
  board: BoardGrid,
  row: number,
  col: number,
  player: PlayerSlot,
  hasPlaced: PlayerFlags,
  sequenceNumber: number,
  maxPlayers: PlayerCount = 2,
  priorEliminated: PlayerFlags = { 1: false, 2: false, 3: false },
): MoveResolution {
  const working = cloneBoard(board);

  // Place 1 orb of the player's colour
  working[row][col].owner = player;
  working[row][col].count += 1;

  const nextHasPlaced: PlayerFlags = {
    1: hasPlaced[1] || player === 1,
    2: hasPlaced[2] || player === 2,
    3: hasPlaced[3] || player === 3,
  };

  let currentEliminated: PlayerFlags = { ...priorEliminated };

  const boardAfterPlace = cloneBoard(working);
  const waves: ReactionWave[] = [];
  let winner: PlayerSlot | null = null;

  const MAX_WAVES = 250;

  for (let waveIndex = 0; waveIndex < MAX_WAVES; waveIndex++) {
    const unstable: Coord[] = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        if (working[r][c].count >= getCriticalMass(r, c)) {
          unstable.push({ row: r, col: c });
        }
      }
    }

    if (unstable.length === 0) {
      break;
    }

    // Stop early if only one survivor remains
    const preStatus = evaluateAliveAndWinner(
      working,
      nextHasPlaced,
      currentEliminated,
      maxPlayers,
    );
    currentEliminated = preStatus.eliminated;
    if (preStatus.winner !== null) {
      winner = preStatus.winner;
      break;
    }

    const explosions: ExplosionEvent[] = [];

    for (const coord of unstable) {
      const cm = getCriticalMass(coord.row, coord.col);
      const cell = working[coord.row][coord.col];
      cell.count -= cm;
      if (cell.count <= 0) {
        cell.count = 0;
        cell.owner = 0;
      } else {
        cell.owner = player;
      }
    }

    for (const coord of unstable) {
      const neighbors = getOrthogonalNeighbors(coord.row, coord.col);
      const targets: ExplosionEvent['targets'] = [];
      for (const n of neighbors) {
        const targetCell = working[n.row][n.col];
        const convertedOpponent = targetCell.owner !== 0 && targetCell.owner !== player;
        targetCell.owner = player;
        targetCell.count += 1;
        targets.push({ to: n, convertedOpponent });
      }
      explosions.push({
        from: coord,
        player,
        targets,
      });
    }

    waves.push({
      waveIndex,
      explosions,
      boardAfterWave: cloneBoard(working),
    });

    const postStatus = evaluateAliveAndWinner(
      working,
      nextHasPlaced,
      currentEliminated,
      maxPlayers,
    );
    currentEliminated = postStatus.eliminated;
    if (postStatus.winner !== null) {
      winner = postStatus.winner;
      break;
    }
  }

  if (winner === null) {
    const finalStatus = evaluateAliveAndWinner(
      working,
      nextHasPlaced,
      currentEliminated,
      maxPlayers,
    );
    currentEliminated = finalStatus.eliminated;
    winner = finalStatus.winner;
  }

  const nextTurn = getNextActiveTurn(player, currentEliminated, maxPlayers);

  return {
    sequenceNumber,
    player,
    placedAt: { row, col },
    boardAfterPlace,
    waves,
    finalBoard: cloneBoard(working),
    hasPlaced: nextHasPlaced,
    eliminated: currentEliminated,
    nextTurn,
    winner,
  };
}
