import { GameState } from '../core/types';

/**
 * UILayer: Manages menu and HUD interactions
 */
export class UILayer {
  private onStartGame?: (seed: number, width: number, height: number, perfectMode: boolean) => void;
  private onBackToMenu?: () => void;
  private onCopySeed?: (seed: number) => void;
  private onPathHint?: () => void;
  private onToggleTerminal?: (visible: boolean) => void;
  private onToggleDebug?: (visible: boolean) => void;
  private onWallThicknessChange?: (value: number) => void;
  private onDownload?: () => void;
  private copyFeedbackTimer?: number;

  constructor() {
    this.setupMenuListener();
    this.setupGameHUDListeners();
  }

  private setupMenuListener(): void {
    const startBtn = document.getElementById('start-btn');
    const seedInput = document.getElementById('seed') as HTMLInputElement;
    const widthInput = document.getElementById('width') as HTMLInputElement;
    const heightInput = document.getElementById('height') as HTMLInputElement;
    const perfectModeInput = document.getElementById('perfect-mode') as HTMLInputElement;
    const pasteSeedBtn = document.getElementById('paste-seed');

    startBtn?.addEventListener('click', () => {
      let seed = seedInput.value ? parseInt(seedInput.value) : Math.floor(Math.random() * 1000000);
      const width = Math.max(15, Math.min(50, parseInt(widthInput.value) || 25));
      const height = Math.max(15, Math.min(50, parseInt(heightInput.value) || 25));
      const perfectMode = perfectModeInput ? perfectModeInput.checked : true;

      this.onStartGame?.(seed, width, height, perfectMode);
    });

    pasteSeedBtn?.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        seedInput.value = text;
      } catch (err) {
        console.error('Failed to read clipboard:', err);
      }
    });
  }

  private setupGameHUDListeners(): void {
    const backBtn = document.getElementById('back-btn');
    const copySeedBtn = document.getElementById('copy-seed');
    const hintBtn = document.getElementById('hint-btn');
    const terminalBtn = document.getElementById('terminal-btn');
    const wallSlider = document.getElementById('wall-thickness') as HTMLInputElement | null;
    const wallValue = document.getElementById('wall-thickness-value');
    const debugBtn = document.getElementById('debug-btn');

    backBtn?.addEventListener('click', () => {
      this.onBackToMenu?.();
    });

    copySeedBtn?.addEventListener('click', () => {
      const seedSpan = document.getElementById('seed-value');
      const seedText = seedSpan?.textContent?.trim();
      if (seedText) {
        const defaultLabel = copySeedBtn.dataset.defaultLabel || copySeedBtn.textContent || 'Copy';
        copySeedBtn.dataset.defaultLabel = defaultLabel;

        const finishCopyFeedback = (): void => {
          if (this.copyFeedbackTimer) {
            window.clearTimeout(this.copyFeedbackTimer);
          }

          copySeedBtn.textContent = 'Copied!';
          this.copyFeedbackTimer = window.setTimeout(() => {
            copySeedBtn.textContent = defaultLabel;
          }, 1200);
        };

        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(seedText).then(finishCopyFeedback).catch(async () => {
            if (this.copyWithFallback(seedText)) {
              finishCopyFeedback();
            }
          });
        } else {
          if (this.copyWithFallback(seedText)) {
            finishCopyFeedback();
          }
        }
      }
    });

    hintBtn?.addEventListener('click', () => {
      this.onPathHint?.();
    });

    terminalBtn?.addEventListener('click', () => {
      const isActive = terminalBtn.classList.toggle('active');
      terminalBtn.textContent = isActive ? 'Terminal On' : 'Terminal View';
      this.onToggleTerminal?.(isActive);
    });

    debugBtn?.addEventListener('click', () => {
      const isActive = debugBtn.classList.toggle('active');
      debugBtn.textContent = isActive ? 'Debug On' : 'Debug View';
      this.onToggleDebug?.(isActive);
    });

    const downloadBtn = document.getElementById('download-btn');
    downloadBtn?.addEventListener('click', () => {
      if (downloadBtn) {
        const prev = downloadBtn.textContent;
        downloadBtn.textContent = 'Preparing...';
        this.onDownload?.();
        setTimeout(() => {
          if (downloadBtn) downloadBtn.textContent = prev || 'Download PNG';
        }, 1200);
      } else {
        this.onDownload?.();
      }
    });

    if (wallSlider) {
      const update = () => {
        const v = parseFloat(wallSlider.value);
        if (wallValue) wallValue.textContent = v.toFixed(2);
        this.onWallThicknessChange?.(v);
      };
      wallSlider.addEventListener('input', update);
      update();
    }
  }

  public showMenu(): void {
    const menu = document.getElementById('menu');
    const gameContainer = document.getElementById('game-container');
    if (menu) menu.style.display = 'grid';
    if (gameContainer) gameContainer.style.display = 'none';
  }

  public showGame(): void {
    const menu = document.getElementById('menu');
    const gameContainer = document.getElementById('game-container');
    if (menu) menu.style.display = 'none';
    if (gameContainer) gameContainer.style.display = 'flex';
  }

  public updateSeedDisplay(seed: number): void {
    const seedSpan = document.getElementById('seed-value');
    if (seedSpan) {
      seedSpan.textContent = seed.toString();
    }
  }

  public setPathHintActive(active: boolean): void {
    const hintBtn = document.getElementById('hint-btn');
    if (hintBtn) {
      hintBtn.textContent = active ? 'Hide Path' : 'Path Hint';
    }
  }

  public setStartGameCallback(callback: (seed: number, width: number, height: number, perfectMode: boolean) => void): void {
    this.onStartGame = callback;
  }

  public setBackToMenuCallback(callback: () => void): void {
    this.onBackToMenu = callback;
  }

  public setPathHintCallback(callback: () => void): void {
    this.onPathHint = callback;
  }

  public setToggleTerminalCallback(callback: (visible: boolean) => void): void {
    this.onToggleTerminal = callback;
  }

  public setDebugModeCallback(callback: (visible: boolean) => void): void {
    this.onToggleDebug = callback;
  }

  public setWallThicknessCallback(callback: (value: number) => void): void {
    this.onWallThicknessChange = callback;
  }

  public setDownloadCallback(callback: () => void): void {
    this.onDownload = callback;
  }


  public setCopySeedCallback(callback: (seed: number) => void): void {
    this.onCopySeed = callback;
  }

  private copyWithFallback(text: string): boolean {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }

    document.body.removeChild(textarea);
    return copied;
  }
}
