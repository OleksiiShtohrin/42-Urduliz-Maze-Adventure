import { MazeGenerator } from '../core/MazeGenerator';
import { MazeState } from '../core/MazeState';
import { PathFinder } from '../core/PathFinder';
import { Renderer } from '../render/Renderer';
import renderMazeToText from '../render/TerminalRenderer';
import { InputController } from '../input/InputController';
import { UILayer } from '../ui/UILayer';
import { GameState, MazeConfig, GameMode, NORTH, EAST, SOUTH, WEST } from '../core/types';

/**
 * Main Game orchestrator
 */
export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: Renderer;
  private inputController: InputController;
  private uiLayer: UILayer;

  private mazeGenerator?: MazeGenerator;
  private gameState?: MazeState;
  private currentMode: GameMode = 'menu';
  private isPathHintVisible = false;
  private isTerminalVisible = false;

  constructor() {
    this.canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
    this.renderer = new Renderer(this.canvas);
    this.inputController = new InputController();
    this.uiLayer = new UILayer();

    this.setupEventListeners();
    this.uiLayer.showMenu();
  }

  private setupEventListeners(): void {
    this.uiLayer.setStartGameCallback((seed, width, height, perfectMode) => {
      this.startGame(seed, width, height, perfectMode);
    });

    this.uiLayer.setBackToMenuCallback(() => {
      this.backToMenu();
    });

    this.uiLayer.setPathHintCallback(() => {
      this.togglePathHint();
    });
    this.uiLayer.setToggleTerminalCallback((visible: boolean) => {
      this.toggleTerminal(visible);
    });
    this.uiLayer.setDebugModeCallback((visible: boolean) => {
      this.renderer.setDebugOverlay(visible);
    });
    this.uiLayer.setWallThicknessCallback((value: number) => {
      this.renderer.setWallThickness(value);
    });
    this.uiLayer.setDownloadCallback(() => {
      this.downloadCanvasPNG();
    });

    this.inputController.setMoveCallback((dx, dy) => {
      if (this.gameState) {
        this.tryMovePlayer(dx, dy);
      }
    });
  }

  /**
   * Try to move player with collision detection against maze walls
   */
  private tryMovePlayer(dx: number, dy: number): void {
    if (!this.gameState) return;
    if (this.currentMode !== 'game' || this.gameState.state.gameOver) return;

    const currentPos = this.gameState.state.playerPos;
    const maze = this.gameState.state.maze;

    // Get the current cell
    const cell = maze[currentPos.y]?.[currentPos.x];
    if (!cell) return;

    const newX = currentPos.x + dx;
    const newY = currentPos.y + dy;

    // Check bounds
    if (newX < 0 || newX >= maze[0].length || newY < 0 || newY >= maze.length) {
      return;
    }

    const targetCell = maze[newY]?.[newX];
    if (!targetCell) return;

    // Require both cells to agree that movement is open
    let canMove = false;

    if (dx > 0) canMove = !(cell.walls & EAST) && !(targetCell.walls & WEST);
    if (dx < 0) canMove = !(cell.walls & WEST) && !(targetCell.walls & EAST);
    if (dy > 0) canMove = !(cell.walls & SOUTH) && !(targetCell.walls & NORTH);
    if (dy < 0) canMove = !(cell.walls & NORTH) && !(targetCell.walls & SOUTH);

    if (canMove && this.gameState.isWalkable({ x: newX, y: newY })) {
      this.gameState.movePlayer(dx, dy);

      if (this.isPathHintVisible && this.gameState.state.currentPath) {
        const refreshedPath = PathFinder.findPath(
          this.gameState.state.maze,
          this.gameState.state.playerPos,
          this.gameState.state.exitPos
        );
        this.gameState.setPathHint(refreshedPath);
      }

      // Check if player reached exit
      if (this.gameState.state.gameOver) {
        this.currentMode = 'gameover';
        this.isPathHintVisible = false;
        this.uiLayer.setPathHintActive(false);
        window.alert('Congratulation!!!');
      }
    }
  }

  private startGame(seed: number, width: number, height: number, perfectMode: boolean): void {
    // Validate input and make room for outer border: internal grid = requested + 2
    width = Math.max(15, Math.min(50, width));
    height = Math.max(15, Math.min(50, height));

    const internalWidth = width + 2; // add left/right border cells
    const internalHeight = height + 2; // add top/bottom border cells

    const config: MazeConfig = {
      seed,
      width: internalWidth,
      height: internalHeight,
      perfectMode,
    };

    // Generate maze
    this.mazeGenerator = new MazeGenerator(config);
    const maze = this.mazeGenerator.generate();

    // Initialize game state
    this.gameState = new MazeState(config);
    this.gameState.state.maze = maze;
    // Entry and exit are placed inside the inner playable area at (1,1) and (w-2,h-2)
    this.gameState.state.entryPos = { x: 1, y: 1 };
    this.gameState.state.exitPos = {
      x: internalWidth - 2,
      y: internalHeight - 2,
    };
    this.gameState.resetPlayer();
    this.isPathHintVisible = false;
    this.uiLayer.setPathHintActive(false);

    // Update UI
    this.uiLayer.updateSeedDisplay(seed);
    this.uiLayer.showGame();

    // Ensure terminal overlay is hidden on start
    const termEl = document.getElementById('terminal-output');
    if (termEl) termEl.style.display = 'none';

    this.currentMode = 'game';
    this.gameLoop();
  }

  private backToMenu(): void {
    this.currentMode = 'menu';
    this.gameState = undefined;
    this.mazeGenerator = undefined;
    this.isPathHintVisible = false;
    this.uiLayer.setPathHintActive(false);
    this.uiLayer.showMenu();
  }

  private togglePathHint(): void {
    if (!this.gameState) return;

    if (this.isPathHintVisible) {
      this.gameState.clearPathHint();
      this.isPathHintVisible = false;
      this.uiLayer.setPathHintActive(false);
      return;
    }

    const path = PathFinder.findPath(
      this.gameState.state.maze,
      this.gameState.state.playerPos,
      this.gameState.state.exitPos
    );

    this.gameState.setPathHint(path);
    this.isPathHintVisible = path.length > 0;
    this.uiLayer.setPathHintActive(this.isPathHintVisible);
  }

  private gameLoop(): void {
    if (this.currentMode !== 'game' || !this.gameState) {
      return;
    }

    // Render current state
    this.renderer.render(this.gameState.state);

    // Update terminal view if active
    if (this.isTerminalVisible) {
      const termEl = document.getElementById('terminal-output');
      if (termEl) {
        try {
          termEl.textContent = renderMazeToText(this.gameState.state, { showPath: true });
          termEl.style.display = 'block';
        } catch (err) {
          termEl.textContent = 'Failed to render terminal view';
        }
      }
    } else {
      const termEl = document.getElementById('terminal-output');
      if (termEl) termEl.style.display = 'none';
    }

    // Request next frame
    requestAnimationFrame(() => this.gameLoop());
  }

  public start(): void {
    console.log('Urduliz Maze Adventure started');
  }

  private downloadCanvasPNG(): void {
    const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const data = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = data;
    a.download = `urduliz-screenshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  private toggleTerminal(visible: boolean): void {
    this.isTerminalVisible = visible;
    const termEl = document.getElementById('terminal-output');
    if (!termEl) return;

    if (visible) {
      try {
        termEl.textContent = this.gameState ? renderMazeToText(this.gameState.state, { showPath: this.isPathHintVisible }) : '';
      } catch (err) {
        termEl.textContent = 'Failed to render terminal view';
      }
      termEl.style.display = 'block';
    } else {
      termEl.style.display = 'none';
    }
  }
}
