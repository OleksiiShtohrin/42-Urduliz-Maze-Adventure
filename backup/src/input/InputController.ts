/**
 * InputController: Handles keyboard and mobile input
 */
export class InputController {
  private keysPressed: { [key: string]: boolean } = {};
  private moveCallback?: (dx: number, dy: number) => void;
  private touchStartX: number = 0;
  private touchStartY: number = 0;
  private touchThreshold: number = 30; // pixels for swipe detection
  private activeDirection: { dx: number; dy: number; key: string } | null = null;
  private movementFrame: number | null = null;
  private lastMovementAt: number = 0;
  private moveRepeatDelay: number = 120;

  constructor() {
    this.setupKeyboardListeners();
    this.setupTouchListeners();
  }

  private setupKeyboardListeners(): void {
    document.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (!this.isMovementKey(key)) return;

      e.preventDefault();
      if (e.repeat) return;
      this.keysPressed[key] = true;
      this.setActiveDirection(key);
      this.triggerMovement();
      this.startMovementLoop();
    });

    document.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      this.keysPressed[key] = false;

      if (this.activeDirection?.key === key) {
        this.activeDirection = this.findNextActiveDirection();
        if (this.activeDirection) {
          this.triggerMovement();
        }

        this.updateMovementLoop();
      }
    });

    window.addEventListener('blur', () => {
      this.keysPressed = {};
      this.activeDirection = null;
      this.stopMovementLoop();
    });
  }

  private isMovementKey(key: string): boolean {
    return key === 'arrowup' || key === 'arrowdown' || key === 'arrowleft' || key === 'arrowright' || key === 'w' || key === 'a' || key === 's' || key === 'd';
  }

  private setActiveDirection(key: string): void {
    if (key === 'arrowup' || key === 'w') this.activeDirection = { dx: 0, dy: -1, key };
    if (key === 'arrowdown' || key === 's') this.activeDirection = { dx: 0, dy: 1, key };
    if (key === 'arrowleft' || key === 'a') this.activeDirection = { dx: -1, dy: 0, key };
    if (key === 'arrowright' || key === 'd') this.activeDirection = { dx: 1, dy: 0, key };
  }

  private findNextActiveDirection(): { dx: number; dy: number; key: string } | null {
    const priorityKeys = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'];

    for (const key of priorityKeys) {
      if (this.keysPressed[key]) {
        if (key === 'arrowup' || key === 'w') return { dx: 0, dy: -1, key };
        if (key === 'arrowdown' || key === 's') return { dx: 0, dy: 1, key };
        if (key === 'arrowleft' || key === 'a') return { dx: -1, dy: 0, key };
        if (key === 'arrowright' || key === 'd') return { dx: 1, dy: 0, key };
      }
    }

    return null;
  }

  private triggerMovement(): void {
    if (!this.moveCallback) return;

    if (!this.activeDirection) return;
    this.moveCallback(this.activeDirection.dx, this.activeDirection.dy);
  }

  private updateMovementLoop(): void {
    if (this.activeDirection) {
      this.startMovementLoop();
    } else {
      this.stopMovementLoop();
    }
  }

  private startMovementLoop(): void {
    if (this.movementFrame !== null || !this.activeDirection) return;

    this.lastMovementAt = performance.now();

    const step = (now: number) => {
      if (!this.activeDirection || !this.moveCallback) {
        this.stopMovementLoop();
        return;
      }

      if (now - this.lastMovementAt >= this.moveRepeatDelay) {
        this.lastMovementAt = now;
        this.moveCallback(this.activeDirection.dx, this.activeDirection.dy);
      }

      this.movementFrame = window.requestAnimationFrame(step);
    };

    this.movementFrame = window.requestAnimationFrame(step);
  }

  private stopMovementLoop(): void {
    if (this.movementFrame !== null) {
      window.cancelAnimationFrame(this.movementFrame);
      this.movementFrame = null;
    }
  }

  private setupTouchListeners(): void {
    // Touch swipe detection for mobile
    document.addEventListener('touchstart', (e) => {
      const touch = e.touches[0];
      this.touchStartX = touch.clientX;
      this.touchStartY = touch.clientY;
    });

    document.addEventListener('touchend', (e) => {
      const touch = e.changedTouches[0];
      const endX = touch.clientX;
      const endY = touch.clientY;

      const deltaX = endX - this.touchStartX;
      const deltaY = endY - this.touchStartY;

      // Determine swipe direction
      const absDeltaX = Math.abs(deltaX);
      const absDeltaY = Math.abs(deltaY);

      if (Math.max(absDeltaX, absDeltaY) > this.touchThreshold) {
        if (absDeltaX > absDeltaY) {
          // Horizontal swipe
          if (deltaX > 0) this.moveCallback?.(1, 0); // Right
          else this.moveCallback?.(-1, 0); // Left
        } else {
          // Vertical swipe
          if (deltaY > 0) this.moveCallback?.(0, 1); // Down
          else this.moveCallback?.(0, -1); // Up
        }
      }
    });
  }

  public setMoveCallback(callback: (dx: number, dy: number) => void): void {
    this.moveCallback = callback;
  }
}
