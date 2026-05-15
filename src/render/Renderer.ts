import { GameState } from '../core/types';
import { Cell, Position, NORTH, EAST, SOUTH, WEST } from '../core/types';
import { getZone42Glyph, isZone42ReservedCell } from '../core/zone42';

/**
 * Renderer: Renders maze and game state to Canvas
 * Simplified block-style design with larger cells and two clear textures
 */
export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cellSize: number = 80;
  private layoutSignature: string = '';
  private cameraX: number = 0;
  private cameraY: number = 0;
  private debugOverlay: boolean = false; // Toggle with Ctrl+D
  // If true, use a unified block texture for both walls and floor (matches A-Maze-ing style)
  private useUnifiedTexture: boolean = true;
  // Wall thickness factor relative to cellSize (adjust to tune appearance)
  private wallThicknessFactor: number = 0.18;

  // Texture cache for performance
  private blockTextures: Map<string, ImageData> = new Map();

  constructor(canvasElement: HTMLCanvasElement) {
    this.canvas = canvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    if (!this.ctx) {
      throw new Error('Failed to get 2D context from canvas');
    }
    // Disable image smoothing to avoid sub-pixel sampling artifacts
    this.ctx.imageSmoothingEnabled = false;
    this.generateBlockTextures();

    // Toggle debug with Ctrl+D
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        this.debugOverlay = !this.debugOverlay;
        console.log('Debug overlay:', this.debugOverlay ? 'ON' : 'OFF');
      }
    });
  }

  public setWallThickness(factor: number): void {
    this.wallThicknessFactor = Math.max(0.05, Math.min(0.5, factor));
  }

  /**
   * Generate two clear textures: wall stone and walkable path
   */
  private generateBlockTextures(): void {
    if (this.useUnifiedTexture) {
      const unified = this.createWallTexture();
      this.blockTextures.set('wall', unified);
      this.blockTextures.set('path', unified);
    } else {
      this.blockTextures.set('wall', this.createWallTexture());
      this.blockTextures.set('path', this.createPathTexture());
    }
  }

  /**
    * Create a flat top-down stone texture for walls
   */
  private createWallTexture(): ImageData {
    const imageData = this.ctx.createImageData(this.cellSize, this.cellSize);
    const data = imageData.data;
    const size = this.cellSize;

    for (let i = 0; i < data.length; i += 4) {
      const pixelIndex = i / 4;
      const x = pixelIndex % size;
      const y = Math.floor(pixelIndex / size);
      // Simple flat stone tone with light per-pixel noise to avoid heavy artifacts
      let base = 120 + ((x * 7 + y * 13) % 8); // subtle deterministic noise
      // add small darker speckles for variety
      const speck = ((x * 3 + y * 5) % 12) === 0 ? -8 : 0;
      const r = Math.max(0, Math.min(255, base + speck));
      const g = Math.max(0, Math.min(255, base + speck));
      const b = Math.max(0, Math.min(255, base + speck));

      data[i] = r;     // R
      data[i + 1] = g; // G
      data[i + 2] = b; // B
      data[i + 3] = 255; // A
  }

    return imageData;
  }

  /**
    * Create a flat top-down path texture for walkable cells
   */
  private createPathTexture(): ImageData {
    const imageData = this.ctx.createImageData(this.cellSize, this.cellSize);
    const data = imageData.data;
    const size = this.cellSize;

    for (let i = 0; i < data.length; i += 4) {
      const pixelIndex = i / 4;
      const x = pixelIndex % size;
      const y = Math.floor(pixelIndex / size);

      let r = 122;
      let g = 146;
      let b = 82;

      const shade = ((Math.floor(x / 40) + Math.floor(y / 40)) % 2) === 0;
      if (shade) {
        r += 6;
        g += 6;
        b += 6;
      } else {
        r -= 4;
        g -= 4;
        b -= 4;
      }

      data[i] = r;     // R
      data[i + 1] = g; // G
      data[i + 2] = b; // B
      data[i + 3] = 255; // A
    }

    return imageData;
  }

  /**
   * Render the entire game state
   */
  public render(state: GameState): void {
    this.updateLayout(state);

    // Simple, readable background
    this.ctx.fillStyle = '#7fc3ff';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (state.maze.length === 0) return;

    // Draw maze
    this.drawMaze(state);

    // Draw zone 42
    this.drawZone42(state);

    // Draw path hint if active
    if (state.currentPath && state.currentPath.length > 0) {
      this.drawPathHint(state.currentPath);
    }

    // Draw markers (entry and exit)
    this.drawMarkers(state);

    // Draw player
    this.drawPlayer(state.playerPos);
  }

  /**
   * Draw the entire maze with a path texture and wall strips
   * Strategy: render ALL cells, but only draw walls on top/left edges to avoid double-drawing.
   * Boundary cells (x=0, y=0) are always walls, so we fill them but don't draw their edges.
   */
  private drawMaze(state: GameState): void {
    const maze = state.maze;
    const wallThickness = Math.max(8, Math.floor(this.cellSize * this.wallThicknessFactor));

    // Pass 1: Fill all cells with the path texture. Walls are drawn as strips in pass 2
    // This avoids solid "closed" blocks and keeps corners consistent (like A-Maze-ing renderer).
    for (let y = 0; y < maze.length; y++) {
      for (let x = 0; x < maze[y].length; x++) {
        const pxI = Math.round(this.worldToScreenX(x));
        const pyI = Math.round(this.worldToScreenY(y));
        this.drawBlockTexture(pxI, pyI, 'path');
      }
    }

    // Pass 2: Draw walls as pixel-aligned filled rectangles to avoid seams.
    // New strategy: draw walls as full-cell blocks for `top` and `left` walls.
    // This mirrors terminal rendering where walls occupy whole cells and creates consistent corners.
    const cs = this.cellSize;
    const wt = Math.max(8, Math.floor(this.cellSize * this.wallThicknessFactor));

    this.ctx.fillStyle = '#222';

    for (let y = 0; y < maze.length; y++) {
      for (let x = 0; x < maze[y].length; x++) {
        const cell = maze[y][x];
        const pxI = Math.round(this.worldToScreenX(x));
        const pyI = Math.round(this.worldToScreenY(y));

        const hasTop = !!(cell.walls & NORTH);
        const hasLeft = !!(cell.walls & WEST);

        if (hasTop || hasLeft) {
          // Draw unified wall block covering the whole cell
          this.drawBlockTexture(pxI, pyI, 'wall');

          // Optionally draw a subtle stroke to emphasize corner edges
          this.ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          this.ctx.lineWidth = Math.max(1, Math.floor(cs * 0.03));
          this.ctx.strokeRect(pxI + 0.5, pyI + 0.5, cs - 1, cs - 1);
        }

        // Debug overlay (show where walls are set)
        if (this.debugOverlay) {
          const debugSize = 8;
          if (cell.walls & NORTH) this.ctx.fillStyle = 'rgba(255, 0, 0, 0.7)', this.ctx.fillRect(pxI, pyI, debugSize, debugSize);
          if (cell.walls & WEST) this.ctx.fillStyle = 'rgba(0, 0, 255, 0.7)', this.ctx.fillRect(pxI, pyI, debugSize, debugSize);
          if (cell.walls & EAST) this.ctx.fillStyle = 'rgba(255, 255, 0, 0.7)', this.ctx.fillRect(pxI + cs - debugSize, pyI, debugSize, debugSize);
          if (cell.walls & SOUTH) this.ctx.fillStyle = 'rgba(0, 255, 255, 0.7)', this.ctx.fillRect(pxI, pyI + cs - debugSize, debugSize, debugSize);
          this.ctx.fillStyle = '#222';
        }
      }
    }

    // Draw outer border outside of maze grid to visually enclose it.
    const outerThickness = Math.max(8, Math.floor(this.cellSize * this.wallThicknessFactor));
    const mazePx = this.worldToScreenX(0);
    const mazePy = this.worldToScreenY(0);
    const mazeW = maze[0].length * this.cellSize;
    const mazeH = maze.length * this.cellSize;

    // outer border: draw as filled rects to avoid seams
    this.ctx.fillStyle = '#222';
    // top
    this.ctx.fillRect(Math.round(mazePx - outerThickness), Math.round(mazePy - outerThickness), Math.round(mazeW + outerThickness * 2), outerThickness);
    // bottom
    this.ctx.fillRect(Math.round(mazePx - outerThickness), Math.round(mazePy + mazeH), Math.round(mazeW + outerThickness * 2), outerThickness);
    // left
    this.ctx.fillRect(Math.round(mazePx - outerThickness), Math.round(mazePy - outerThickness), outerThickness, Math.round(mazeH + outerThickness * 2));
    // right
    this.ctx.fillRect(Math.round(mazePx + mazeW), Math.round(mazePy - outerThickness), outerThickness, Math.round(mazeH + outerThickness * 2));
  }

  /**
   * Draw a textured block at the given position
   */
  private drawBlockTexture(px: number, py: number, type: string): void {
    const texture = this.blockTextures.get(type);
    if (!texture) return;

    // Put the texture image data on the canvas
    this.ctx.putImageData(texture, Math.floor(px), Math.floor(py));
  }

  /**
   * Draw a wall strip using the wall texture
   */
  private drawWallStrip(px: number, py: number, width: number, height: number): void {
    const texture = this.blockTextures.get('wall');
    if (!texture) return;

    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = this.cellSize;
    sourceCanvas.height = this.cellSize;
    const sourceCtx = sourceCanvas.getContext('2d');
    if (!sourceCtx) return;

    // Avoid smoothing when drawing the texture to the main canvas
    sourceCtx.imageSmoothingEnabled = false;

    sourceCtx.putImageData(texture, 0, 0);
    // Expand destination rect by 1px on each side to cover possible seams
    const dx = Math.floor(px) - 1;
    const dy = Math.floor(py) - 1;
    const dw = Math.ceil(width) + 2;
    const dh = Math.ceil(height) + 2;
    this.ctx.drawImage(sourceCanvas, 0, 0, this.cellSize, this.cellSize, dx, dy, dw, dh);
  }

  /**
   * Draw zone 42 with special animated block design
   */
  private drawZone42(state: GameState): void {
    const z = state.zone42;
    const pulse = (Math.sin(Date.now() / 800) + 1) / 2;

    for (let localY = 0; localY < z.height; localY++) {
      for (let localX = 0; localX < z.width; localX++) {
        const worldX = z.x + localX;
        const worldY = z.y + localY;
        const glyph = getZone42Glyph(worldX, worldY, z);

        if (glyph === null || glyph === '#') {
          continue;
        }

        const px = this.worldToScreenX(worldX);
        const py = this.worldToScreenY(worldY);

        if (glyph === '4') {
          this.ctx.fillStyle = `rgba(86, 93, 104, ${0.92 + pulse * 0.06})`;
        } else {
          this.ctx.fillStyle = `rgba(214, 173, 55, ${0.92 + pulse * 0.06})`;
        }

        this.ctx.fillRect(px, py, this.cellSize, this.cellSize);
        this.ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(px, py, this.cellSize, this.cellSize);
      }
    }
  }


  /**
   * Draw entry and exit markers with simple readable blocks
   */
  private drawMarkers(state: GameState): void {
    const entryPx = this.worldToScreenX(state.entryPos.x);
    const entryPy = this.worldToScreenY(state.entryPos.y);

    this.ctx.fillStyle = 'rgba(90, 180, 90, 0.65)';
    this.ctx.fillRect(entryPx + 10, entryPy + 10, this.cellSize - 20, this.cellSize - 20);
    this.ctx.strokeStyle = 'rgba(50, 120, 50, 0.95)';
    this.ctx.lineWidth = 3;
    this.ctx.strokeRect(entryPx + 10, entryPy + 10, this.cellSize - 20, this.cellSize - 20);

    const exitPx = this.worldToScreenX(state.exitPos.x);
    const exitPy = this.worldToScreenY(state.exitPos.y);

    const glowIntensity = (Math.sin(Date.now() / 500) + 1) / 2; // 0 to 1

    this.ctx.fillStyle = `rgba(255, 170, 60, ${0.55 + glowIntensity * 0.2})`;
    this.ctx.fillRect(exitPx + 10, exitPy + 10, this.cellSize - 20, this.cellSize - 20);
    this.ctx.strokeStyle = `rgba(255, 220, 120, ${0.7 + glowIntensity * 0.2})`;
    this.ctx.lineWidth = 3;
    this.ctx.strokeRect(exitPx + 10, exitPy + 10, this.cellSize - 20, this.cellSize - 20);
  }

  /**
   * Draw player character as a simple block marker
   */
  private drawPlayer(pos: Position): void {
    const px = this.worldToScreenX(pos.x);
    const py = this.worldToScreenY(pos.y);
    const centerX = px + this.cellSize / 2;
    const centerY = py + this.cellSize / 2;

    const size = Math.floor(this.cellSize * 0.34);
    this.ctx.fillStyle = '#f4f1e8';
    this.ctx.fillRect(centerX - size / 2, centerY - size / 2, size, size);
    this.ctx.strokeStyle = '#2d2d2d';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(centerX - size / 2, centerY - size / 2, size, size);
    this.ctx.fillStyle = '#202020';
    this.ctx.fillRect(centerX - 3, centerY - 3, 6, 6);
  }

  /**
   * Draw path hint (highlighted cells as a subtle line with glowing waypoints)
   */
  private drawPathHint(path: Position[]): void {
    if (path.length === 0) return;

    // Draw path as glowing particles
    this.ctx.strokeStyle = 'rgba(255, 200, 0, 0.6)';
    this.ctx.lineWidth = 2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    this.ctx.beginPath();
    
    for (let i = 0; i < path.length; i++) {
      const pos = path[i];
      const px = this.worldToScreenX(pos.x) + this.cellSize / 2;
      const py = this.worldToScreenY(pos.y) + this.cellSize / 2;

      if (i === 0) {
        this.ctx.moveTo(px, py);
      } else {
        this.ctx.lineTo(px, py);
      }
    }
    
    this.ctx.stroke();

    // Golden waypoints along the path (like torches)
    for (let i = 0; i < path.length; i += Math.ceil(path.length / 6)) {
      const pos = path[i];
      const px = this.worldToScreenX(pos.x) + this.cellSize / 2;
      const py = this.worldToScreenY(pos.y) + this.cellSize / 2;

      // Outer glow
      this.ctx.fillStyle = 'rgba(255, 200, 0, 0.4)';
      this.ctx.beginPath();
      this.ctx.arc(px, py, this.cellSize / 4, 0, Math.PI * 2);
      this.ctx.fill();

      // Inner bright spot
      this.ctx.fillStyle = 'rgba(255, 255, 100, 0.8)';
      this.ctx.beginPath();
      this.ctx.arc(px, py, this.cellSize / 6, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  private updateLayout(state: GameState): void {
    const signature = `${window.innerWidth}x${window.innerHeight}`;
    const availableWidth = Math.min(Math.max(640, window.innerWidth - 24), 1800);
    const availableHeight = Math.min(Math.max(480, window.innerHeight - 120), 1200);

    if (signature !== this.layoutSignature) {
      this.canvas.width = availableWidth;
      this.canvas.height = availableHeight;
      this.canvas.style.width = `${availableWidth}px`;
      this.canvas.style.height = `${availableHeight}px`;
      this.layoutSignature = signature;
    }

    const mazeWidth = state.config.width * this.cellSize;
    const mazeHeight = state.config.height * this.cellSize;
    const playerCenterX = (state.playerPos.x + 0.5) * this.cellSize;
    const playerCenterY = (state.playerPos.y + 0.5) * this.cellSize;

    if (mazeWidth <= this.canvas.width) {
      this.cameraX = -(this.canvas.width - mazeWidth) / 2;
    } else {
      this.cameraX = Math.min(Math.max(playerCenterX - this.canvas.width / 2, 0), mazeWidth - this.canvas.width);
    }

    if (mazeHeight <= this.canvas.height) {
      this.cameraY = -(this.canvas.height - mazeHeight) / 2;
    } else {
      this.cameraY = Math.min(Math.max(playerCenterY - this.canvas.height / 2, 0), mazeHeight - this.canvas.height);
    }

    // Pixel snapping avoids sub-pixel seams that look like random tiny partitions.
    this.cameraX = Math.round(this.cameraX);
    this.cameraY = Math.round(this.cameraY);
  }

  private worldToScreenX(cellX: number): number {
    return cellX * this.cellSize - this.cameraX;
  }

  private worldToScreenY(cellY: number): number {
    return cellY * this.cellSize - this.cameraY;
  }
}
