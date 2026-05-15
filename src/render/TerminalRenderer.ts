import { GameState, NORTH, EAST, SOUTH, WEST } from '../core/types';
import { isZone42ReservedCell } from '../core/zone42';

const WALL = '██';
const EMPTY = '  ';
const PATH = '▓▓';
const ENTRY = '▓▓';
const EXIT = '▓▓';
const CELL42 = '▓▓';

export interface TerminalRenderOptions {
  showPath?: boolean;
  color?: boolean; // placeholder, ANSI not implemented here
}

export function renderMazeToText(state: GameState, opts?: TerminalRenderOptions): string {
  const options = Object.assign({ showPath: true, color: false }, opts || {});

  const width = state.config.width;
  const height = state.config.height;

  // Build bitmask grid from Cell.walls
  const grid: number[][] = [];
  for (let y = 0; y < height; y++) {
    const row: number[] = [];
    for (let x = 0; x < width; x++) {
      const cell = state.maze[y]?.[x];
      if (!cell) {
        row.push(NORTH | EAST | SOUTH | WEST);
        continue;
      }
      row.push(cell.walls);
    }
    grid.push(row);
  }

  const entry = [state.entryPos.x, state.entryPos.y] as [number, number];
  const exitPos = [state.exitPos.x, state.exitPos.y] as [number, number];

  const pathCells = new Set<string>();
  if (options.showPath && state.currentPath) {
    for (const p of state.currentPath) {
      pathCells.add(`${p.x},${p.y}`);
    }
  }

  const cells42 = new Set<string>();
  for (let y = 0; y < state.zone42.height; y++) {
    for (let x = 0; x < state.zone42.width; x++) {
      const wx = state.zone42.x + x;
      const wy = state.zone42.y + y;
      if (isZone42ReservedCell(wx, wy, state.zone42)) cells42.add(`${wx},${wy}`);
    }
  }

  const lines: string[] = [];

  // top border
  lines.push(WALL.repeat(2 * width + 1));

  for (let y = 0; y < height; y++) {
    // middle line: vertical walls and cell content
    const mid: string[] = [WALL];
    for (let x = 0; x < width; x++) {
      const cellMask = grid[y][x];

      let char = EMPTY;
      if (x === entry[0] && y === entry[1]) char = ENTRY;
      else if (x === exitPos[0] && y === exitPos[1]) char = EXIT;
      else if (cells42.has(`${x},${y}`)) char = CELL42;
      else if (pathCells.has(`${x},${y}`)) char = PATH;

      mid.push(char);
      mid.push((cellMask & EAST) ? WALL : EMPTY);
    }
    lines.push(mid.join(''));

    // bottom line: horizontal walls
    const bot: string[] = [WALL];
    for (let x = 0; x < width; x++) {
      const cellMask = grid[y][x];
      bot.push((cellMask & SOUTH) ? WALL : EMPTY);
      bot.push(WALL);
    }
    lines.push(bot.join(''));
  }

  return lines.join('\n');
}

export default renderMazeToText;
