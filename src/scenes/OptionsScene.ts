import Phaser from 'phaser';

const SCALES = [75, 100, 125, 150, 200];

export class OptionsScene extends Phaser.Scene {
  private returnTo = 'MainMenuScene';
  private scaleText?: Phaser.GameObjects.Text;
  private fullscreenText?: Phaser.GameObjects.Text;
  private selectedScale = 90;
  constructor() { super('OptionsScene'); }
  init(data: { returnTo?: string }): void { this.returnTo = data.returnTo ?? 'MainMenuScene'; }
  create(): void {
    this.cameras.main.setBackgroundColor('#22241f');
    this.add.rectangle(192, 108, 330, 174, 0x303229).setStrokeStyle(2, 0x77745f);
    this.add.text(192, 42, 'DISPLAY / OPTIONS', { fontFamily: 'monospace', fontSize: '17px', color: '#e6dfc9', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(192, 64, 'Logical resolution stays 384 × 216. Pixels stay crisp.', { fontFamily: 'monospace', fontSize: '8px', color: '#aaa58f' }).setOrigin(0.5);
    this.selectedScale = Number(localStorage.getItem('status-blocked-scale') ?? 100);
    this.add.text(69, 98, 'DISPLAY SCALE', { fontFamily: 'monospace', fontSize: '9px', color: '#e6dfc9' });
    this.button(151, 100, '−', () => this.shiftScale(-1)); this.scaleText = this.add.text(192, 100, `${this.selectedScale}%`, { fontFamily: 'monospace', fontSize: '11px', color: '#d8b86c' }).setOrigin(0.5);
    this.button(233, 100, '+', () => this.shiftScale(1));
    this.add.text(69, 130, 'WINDOW MODE', { fontFamily: 'monospace', fontSize: '9px', color: '#e6dfc9' });
    this.fullscreenText = this.add.text(213, 130, this.scale.isFullscreen ? 'FULLSCREEN' : 'WINDOWED', { fontFamily: 'monospace', fontSize: '9px', color: '#d8b86c' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.fullscreenText.on('pointerdown', () => { this.scale.toggleFullscreen(); this.time.delayedCall(100, () => this.fullscreenText?.setText(this.scale.isFullscreen ? 'FULLSCREEN' : 'WINDOWED')); });
    this.add.text(192, 158, 'Fullscreen: click above or press F. Esc returns.', { fontFamily: 'monospace', fontSize: '8px', color: '#aaa58f' }).setOrigin(0.5);
    this.button(192, 183, 'BACK', () => this.returnBack());
    this.input.keyboard?.on('keydown-ESC', () => this.returnBack());
    this.input.keyboard?.on('keydown-F', () => { this.scale.toggleFullscreen(); });
    this.applyScale();
  }
  private shiftScale(delta: number): void {
    const index = SCALES.indexOf(this.selectedScale);
    this.selectedScale = SCALES[(index + delta + SCALES.length) % SCALES.length];
    localStorage.setItem('status-blocked-scale', String(this.selectedScale)); this.scaleText?.setText(`${this.selectedScale}%`); this.applyScale();
  }
  private applyScale(): void { window.dispatchEvent(new CustomEvent('display-scale', { detail: this.selectedScale })); }
  private returnBack(): void {
    if (this.returnTo === 'OfficeScene') {
      this.scene.stop();
      this.scene.resume('OfficeScene');
      return;
    }
    this.scene.start(this.returnTo);
  }
  private button(x: number, y: number, label: string, action: () => void): void {
    const rect = this.add.rectangle(x, y, 56, 18, 0x4a4b3b).setStrokeStyle(1, 0x85816a).setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, { fontFamily: 'monospace', fontSize: '9px', color: '#e6dfc9', fontStyle: 'bold' }).setOrigin(0.5).setInteractive();
    rect.on('pointerover', () => rect.setFillStyle(0x65634d)); rect.on('pointerout', () => rect.setFillStyle(0x4a4b3b)); rect.on('pointerdown', action); text.on('pointerdown', action);
  }
}
