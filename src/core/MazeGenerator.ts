import { Cell, MazeConfig, NORTH, EAST, SOUTH, WEST } from './types';
import { getZone42ReservedCells, isZone42ReservedCell } from './zone42';
import { PathFinder } from './PathFinder';

/**
 * MazeGenerator: DFS Recursive Backtracker algorithm
 * Generates a seeded maze and can optionally add loops when perfect mode is off
 */
export class MazeGenerator {
  private width: number;
  private height: number;
  private seed: number;
  private perfectMode: boolean;
  private maze: Cell[][];
  private visited: boolean[][];
  private randomState: number;

  // Zone 42 boundaries
  private zone42: { x: number; y: number; width: number; height: number };

  constructor(config: MazeConfig) {
    this.width = config.width;
    this.height = config.height;
    this.seed = config.seed;
    this.perfectMode = config.perfectMode;
    this.maze = [];
    this.visited = [];
    this.randomState = config.seed;

    // Calculate zone 42 position (centered)
    this.zone42 = {
      x: Math.floor((this.width - 7) / 2),
      y: Math.floor((this.height - 5) / 2),
      width: 7,
      height: 5,
    };

  }

  // Optional hook for animation steps (no-op in this port)
  private _step(): void {
    return;
  }

  private getExitInteriorX(): number {
    const candidate = this.width - 2;
    return candidate % 2 === 0 ? candidate - 1 : candidate;
  }

  private getExitInteriorY(): number {
    const candidate = this.height - 2;
    return candidate % 2 === 0 ? candidate - 1 : candidate;
  }

  /**
   * Generate the maze using seed for reproducibility
   */
  public generate(): Cell[][] {
    const MAX_ATTEMPTS = 200;
    const baseSeed = this.seed;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // set random state for this attempt
      if (typeof baseSeed === 'number') {
        this.randomState = baseSeed + attempt;
      } else {
        this.randomState = Math.floor(Math.random() * 0x7fffffff);
      }

      // Initialize grid and visited
      this.initializeMaze();
      this.initializeVisited();

      // Carve from entry (1,1) if within bounds
      const sx = Math.min(Math.max(1, 1), this.width - 2);
      const sy = Math.min(Math.max(1, 1), this.height - 2);
      this.carvePath(sx, sy);

      if (!this.perfectMode) {
        this.addExtraLoops();
      }

      // Keep the 42 glyph cells solid and reserved
      this.reserveZone42Cells();

      // Open edge portals after generation so entry/exit are always reachable
      this.openPortals();

      // Ensure the core route (entry -> exit) is always carved.
      this.ensureEntryToExitPath();

      // Ensure there are no fully closed cells except the reserved Zone 42 cells.
      this.openIsolatedCells();

      // Reject mazes with large open 3x3 areas
      if (this._has3x3OpenArea()) {
        continue;
      }

      const start = { x: 1, y: 1 };
      const goal = { x: this.getExitInteriorX(), y: this.getExitInteriorY() };
      if (PathFinder.findPath(this.maze, start, goal).length > 0) {
        return this.maze;
      }
    }

    // Fallback: return the last generated maze even if not perfect
    return this.maze;
  }

  /**
   * Open any fully-closed cells (all four walls) that are not part of Zone 42.
   * This ensures there are no isolated closed cells left after generation.
   */
  private openIsolatedCells(): void {
    for (let y = 1; y < this.height - 1; y++) {
      for (let x = 1; x < this.width - 1; x++) {
        if (isZone42ReservedCell(x, y, this.zone42)) continue;

        const cell = this.maze[y][x];
        if (!cell) continue;

        const isFullyClosed = (cell.walls & (NORTH | EAST | SOUTH | WEST)) === (NORTH | EAST | SOUTH | WEST);
        if (!isFullyClosed) continue;

        // Try to open a passage to any non-reserved neighbor (prefer top, right, bottom, left)
        const neighbors: Array<{ nx: number; ny: number; side: 'top' | 'right' | 'bottom' | 'left' }> = [
          { nx: x, ny: y - 1, side: 'top' },
          { nx: x + 1, ny: y, side: 'right' },
          { nx: x, ny: y + 1, side: 'bottom' },
          { nx: x - 1, ny: y, side: 'left' },
        ];

        for (const n of neighbors) {
          if (n.nx <= 0 || n.nx >= this.width - 1 || n.ny <= 0 || n.ny >= this.height - 1) continue;
          if (isZone42ReservedCell(n.nx, n.ny, this.zone42)) continue;
          const neighborCell = this.maze[n.ny][n.nx];
          if (!neighborCell) continue;

          if (n.side === 'top') {
            cell.walls &= ~NORTH;
            neighborCell.walls &= ~SOUTH;
          } else if (n.side === 'right') {
            cell.walls &= ~EAST;
            neighborCell.walls &= ~WEST;
          } else if (n.side === 'bottom') {
            cell.walls &= ~SOUTH;
            neighborCell.walls &= ~NORTH;
          } else if (n.side === 'left') {
            cell.walls &= ~WEST;
            neighborCell.walls &= ~EAST;
          }

          break; // opened one neighbor, move on
        }
      }
    }
  }

  private _has3x3OpenArea(): boolean {
    if (this.width < 3 || this.height < 3) return false;

    for (let y = 0; y < this.height - 2; y++) {
      for (let x = 0; x < this.width - 2; x++) {
        let ok = true;

        // Check horizontal openings inside the 3x3 block
        for (let dy = 0; dy < 3; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            if (this.maze[y + dy][x + dx].walls & EAST) {
              ok = false;
              break;
            }
          }
          if (!ok) break;
        }

        if (!ok) continue;

        // Check vertical openings inside the 3x3 block
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 3; dx++) {
            if (this.maze[y + dy][x + dx].walls & SOUTH) {
              ok = false;
              break;
            }
          }
          if (!ok) break;
        }

        if (ok) return true;
      }
    }

    return false;
  }

  private initializeMaze(): void {
    this.maze = [];
    for (let y = 0; y < this.height; y++) {
      const row: Cell[] = [];
      for (let x = 0; x < this.width; x++) {
        row.push({
          x,
          y,
          walls: NORTH | EAST | SOUTH | WEST,
        });
      }
      this.maze.push(row);
    }
  }

  private initializeVisited(): void {
    this.visited = [];
    for (let y = 0; y < this.height; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < this.width; x++) {
        // Mark borders and reserved 42 glyph cells as visited to avoid carving through them
        row.push(x === 0 || y === 0 || x === this.width - 1 || y === this.height - 1 || isZone42ReservedCell(x, y, this.zone42));
      }
      this.visited.push(row);
    }
  }

  /**
   * Keep the reserved 42 glyph cells fully blocked.
   */
  private reserveZone42Cells(): void {
    for (const cell of getZone42ReservedCells(this.zone42)) {
      if (!this.maze[cell.y]?.[cell.x]) continue;
      // set all walls
      this.maze[cell.y][cell.x].walls = NORTH | EAST | SOUTH | WEST;
      this.visited[cell.y][cell.x] = true;

      // Keep wall consistency: neighbors must also stay closed toward reserved cells.
      if (this.maze[cell.y - 1]?.[cell.x]) this.maze[cell.y - 1][cell.x].walls |= SOUTH;
      if (this.maze[cell.y + 1]?.[cell.x]) this.maze[cell.y + 1][cell.x].walls |= NORTH;
      if (this.maze[cell.y]?.[cell.x - 1]) this.maze[cell.y][cell.x - 1].walls |= EAST;
      if (this.maze[cell.y]?.[cell.x + 1]) this.maze[cell.y][cell.x + 1].walls |= WEST;
    }
  }

  private ensureEntryToExitPath(): void {
    const start = { x: 1, y: 1 };
    const goal = { x: this.getExitInteriorX(), y: this.getExitInteriorY() };

    if (PathFinder.findPath(this.maze, start, goal).length > 0) {
      return;
    }

    const fallbackPath = this.findFallbackPath(start, goal);
    if (fallbackPath.length < 2) {
      return;
    }

    for (let i = 0; i < fallbackPath.length - 1; i++) {
      this.openAdjacentPassage(fallbackPath[i], fallbackPath[i + 1]);
    }
  }

  private findFallbackPath(
    start: { x: number; y: number },
    goal: { x: number; y: number }
  ): Array<{ x: number; y: number }> {
    const queue: Array<{ x: number; y: number }> = [start];
    const visited = new Set<string>([`${start.x},${start.y}`]);
    const parent = new Map<string, string>();

    const directions = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];

    while (queue.length > 0) {
      const current = queue.shift()!;

      if (current.x === goal.x && current.y === goal.y) {
        break;
      }

      for (const dir of directions) {
        const nx = current.x + dir.dx;
        const ny = current.y + dir.dy;
        const key = `${nx},${ny}`;

        if (nx <= 0 || nx >= this.width - 1 || ny <= 0 || ny >= this.height - 1) {
          continue;
        }

        if (isZone42ReservedCell(nx, ny, this.zone42)) {
          continue;
        }

        if (visited.has(key)) {
          continue;
        }

        visited.add(key);
        parent.set(key, `${current.x},${current.y}`);
        queue.push({ x: nx, y: ny });
      }
    }

    const goalKey = `${goal.x},${goal.y}`;
    if (!visited.has(goalKey)) {
      return [];
    }

    const path: Array<{ x: number; y: number }> = [];
    let key: string | undefined = goalKey;

    while (key) {
      const [x, y] = key.split(',').map(Number);
      path.push({ x, y });
      key = parent.get(key);
    }

    path.reverse();
    return path;
  }

  private openAdjacentPassage(a: { x: number; y: number }, b: { x: number; y: number }): void {
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) {
      return;
    }
    if (b.x === a.x + 1) {
      this.maze[a.y][a.x].walls &= ~EAST;
      this.maze[b.y][b.x].walls &= ~WEST;
      return;
    }

    if (b.x === a.x - 1) {
      this.maze[a.y][a.x].walls &= ~WEST;
      this.maze[b.y][b.x].walls &= ~EAST;
      return;
    }

    if (b.y === a.y + 1) {
      this.maze[a.y][a.x].walls &= ~SOUTH;
      this.maze[b.y][b.x].walls &= ~NORTH;
      return;
    }

    if (b.y === a.y - 1) {
      this.maze[a.y][a.x].walls &= ~NORTH;
      this.maze[b.y][b.x].walls &= ~SOUTH;
    }
  }

  /**
   * DFS carving algorithm
   * 1. Mark current cell as visited
   * 2. Remove wall to random unvisited neighbor
   * 3. Recursively carve from that neighbor
   * 4. Backtrack when all neighbors visited
   */
  private carvePath(x: number, y: number): void {
    // Use iterative DFS with stack to match A-Maze-ing approach (neighbor step = 1)
    const stack: Array<{ x: number; y: number }> = [{ x, y }];
    this.visited[y][x] = true;

    const moves = [
      { dx: 0, dy: -1, dir: NORTH, opposite: SOUTH },
      { dx: 1, dy: 0, dir: EAST, opposite: WEST },
      { dx: 0, dy: 1, dir: SOUTH, opposite: NORTH },
      { dx: -1, dy: 0, dir: WEST, opposite: EAST },
    ];

    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const cx = current.x;
      const cy = current.y;

      const candidates: Array<{ x: number; y: number; dir: number; opp: number }> = [];
      for (const m of moves) {
        const nx = cx + m.dx;
        const ny = cy + m.dy;
        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
          if (!this.visited[ny][nx] && !isZone42ReservedCell(nx, ny, this.zone42)) {
            candidates.push({ x: nx, y: ny, dir: m.dir, opp: m.opposite });
          }
        }
      }

      if (candidates.length === 0) {
        stack.pop();
        continue;
      }

      const idx = this.seededRandom(0, candidates.length - 1);
      const chosen = candidates[idx];

      // Remove wall between current and chosen
      this.maze[cy][cx].walls &= ~chosen.dir;
      this.maze[chosen.y][chosen.x].walls &= ~chosen.opp;

      this.visited[chosen.y][chosen.x] = true;
      stack.push({ x: chosen.x, y: chosen.y });
      this._step();
    }
  }

  /**
   * Seeded random number generator (linear congruential generator)
   * Ensures reproducibility: same seed always produces same sequence
   */
  private seededRandom(min: number, max: number): number {
    // Linear Congruential Generator
    this.randomState = (this.randomState * 1664525 + 1013904223) & 0x7fffffff;
    return min + (this.randomState % (max - min + 1));
  }
  /**
   * Remove wall between two adjacent cells (they are 2 cells apart)
   */
  private removeWall(x1: number, y1: number, x2: number, y2: number): void {
    // Assume x2,y2 is an adjacent neighbor (dx,dy in {-1,0,1})
    if (x2 === x1 + 1 && y2 === y1) {
      this.maze[y1][x1].walls &= ~EAST;
      this.maze[y2][x2].walls &= ~WEST;
    } else if (x2 === x1 - 1 && y2 === y1) {
      this.maze[y1][x1].walls &= ~WEST;
      this.maze[y2][x2].walls &= ~EAST;
    } else if (y2 === y1 + 1 && x2 === x1) {
      this.maze[y1][x1].walls &= ~SOUTH;
      this.maze[y2][x2].walls &= ~NORTH;
    } else if (y2 === y1 - 1 && x2 === x1) {
      this.maze[y1][x1].walls &= ~NORTH;
      this.maze[y2][x2].walls &= ~SOUTH;
    }
  }

  /**
   * Create a few extra openings so the maze gets loops when perfect mode is off.
   */
  private addExtraLoops(): void {
    // Similar to A-Maze-ing: remove a limited number of east-west walls to create loops
    const extra = Math.max(1, Math.floor((this.width * this.height) / 10));
    for (let i = 0; i < extra; i++) {
      // Pick interior horizontal neighbor pairs only (avoid border cells at 0 and width-1)
      if (this.width < 4 || this.height < 3) continue;
      const x = this.seededRandom(1, this.width - 3); // ensures x+1 <= width-2 (interior)
      const y = this.seededRandom(1, this.height - 2); // interior rows only
      if (!isZone42ReservedCell(x, y, this.zone42) && !isZone42ReservedCell(x + 1, y, this.zone42)) {
        this.maze[y][x].walls &= ~EAST;
        this.maze[y][x + 1].walls &= ~WEST;
      }
    }
  }

  /**
   * Open the top entry and bottom-right exit portals.
   */
  private openPortals(): void {
    const entryBorder = { x: 1, y: 0 };
    const entryInterior = { x: 1, y: 1 };
    const exitBorderX = this.getExitInteriorX();
    const exitBorderY = this.height - 1;
    const exitInteriorY = this.getExitInteriorY();
    const exitBorder = { x: exitBorderX, y: exitBorderY };
    const exitInterior = { x: exitBorderX, y: exitInteriorY };
    const exitCorridor = { x: exitBorderX, y: exitInteriorY + 1 };

    if (this.maze[entryBorder.y]?.[entryBorder.x] && this.maze[entryInterior.y]?.[entryInterior.x]) {
      this.maze[entryBorder.y][entryBorder.x].walls &= ~SOUTH;
      this.maze[entryInterior.y][entryInterior.x].walls &= ~NORTH;
    }

    if (this.maze[exitBorder.y]?.[exitBorder.x] && this.maze[exitInterior.y]?.[exitInterior.x]) {
      if (this.maze[exitCorridor.y]?.[exitCorridor.x]) {
        this.maze[exitInterior.y][exitInterior.x].walls &= ~SOUTH;
        this.maze[exitCorridor.y][exitCorridor.x].walls &= ~NORTH;
        this.maze[exitCorridor.y][exitCorridor.x].walls &= ~SOUTH;
        this.maze[exitBorder.y][exitBorder.x].walls &= ~NORTH;
      } else {
        this.maze[exitBorder.y][exitBorder.x].walls &= ~NORTH;
        this.maze[exitInterior.y][exitInterior.x].walls &= ~SOUTH;
      }
    }
  }
}
