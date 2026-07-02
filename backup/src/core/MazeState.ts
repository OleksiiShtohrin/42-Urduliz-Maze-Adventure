import { GameState, MazeConfig, Position } from './types';
import { isZone42ReservedCell } from './zone42';

/**
 * MazeState: Manages game state representation
 */
export class MazeState {
  public state: GameState;

  private getExitInteriorY(height: number): number {
    const candidate = height - 2;
    return candidate % 2 === 0 ? candidate - 1 : candidate;
  }

  constructor(config: MazeConfig) {
    const zone42 = {
      x: Math.floor((config.width - 7) / 2),
      y: Math.floor((config.height - 5) / 2),
      width: 7,
      height: 5,
    };

    const exitInteriorX = (config.width - 2) % 2 === 0 ? config.width - 3 : config.width - 2;
    const exitInteriorY = this.getExitInteriorY(config.height);

    this.state = {
      config,
      maze: [],
      playerPos: { x: 1, y: 1 },
      entryPos: { x: 1, y: 1 },
      exitPos: { x: exitInteriorX, y: exitInteriorY },
      zone42,
      currentPath: null,
      gameOver: false,
    };
  }

  /**
   * Check if position is walkable (not a wall, not in zone 42)
   */
  public isWalkable(pos: Position): boolean {
    // Check bounds
    if (pos.x < 0 || pos.x >= this.state.config.width || pos.y < 0 || pos.y >= this.state.config.height) {
      return false;
    }

    // Only the reserved 42 glyph cells are blocked; the # cells stay part of the maze.
    if (isZone42ReservedCell(pos.x, pos.y, this.state.zone42)) {
      return false;
    }

    // If we don't have maze data yet, can't validate walls
    if (this.state.maze.length === 0) {
      return true;
    }

    return !!this.state.maze[pos.y]?.[pos.x];
  }

  /**
   * Move player in given direction (if walkable)
   */
  public movePlayer(dx: number, dy: number): boolean {
    const newX = this.state.playerPos.x + dx;
    const newY = this.state.playerPos.y + dy;

    if (this.isWalkable({ x: newX, y: newY })) {
      this.state.playerPos = { x: newX, y: newY };

      // Check if reached exit
      if (newX === this.state.exitPos.x && newY === this.state.exitPos.y) {
        this.state.gameOver = true;
      }

      return true;
    }
    return false;
  }

  /**
   * Reset player position to entry
   */
  public resetPlayer(): void {
    this.state.playerPos = { ...this.state.entryPos };
    this.state.gameOver = false;
    this.state.currentPath = null;
  }

  /**
   * Set path hint for current player position
   */
  public setPathHint(path: Position[]): void {
    this.state.currentPath = path;
  }

  /**
   * Clear path hint
   */
  public clearPathHint(): void {
    this.state.currentPath = null;
  }
}
