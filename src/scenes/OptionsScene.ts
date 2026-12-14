import Phaser from 'phaser';

const SCALES = [75, 100, 125, 150, 200];

export class OptionsScene extends Phaser.Scene {
  private returnTo = 'MainMenuScene';
  private scaleText?: Phaser.GameObjects.Text;
  private fullscreenText?: Phaser.GameObjects.Text;
  private fullscreenButton?: Phaser.GameObjects.Rectangle;
  private selectedScale = 100;
  constructor() { super('OptionsScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, resolution: 4 });
  }
  init(data: { returnTo?: string }): void { this.returnTo = data.returnTo ?? 'MainMenuScene'; }
  create(): void {
    this.cameras.main.setViewport(0, 0, 768, 432).setZoom(2).setScroll(-192, -108);
    this.cameras.main.setBackgroundColor('#245241');
    this.add.rectangle(192, 108, 342, 178, 0xf7eccb).setStrokeStyle(3, 0xe66c4e);
    this.addText(192, 39, 'DISPLAY / OPTIONS', { fontFamily: 'Arial, sans-serif', fontSize: '17px', color: '#173a32', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 62, '100% window: 768 × 432 · text rasterized at 4× resolution', { fontFamily: 'Arial, sans-serif', fontSize: '9px', color: '#52715a' }).setOrigin(0.5);
    const savedScale = Number(localStorage.getItem('status-blocked-scale') ?? 100);
    this.selectedScale = SCALES.includes(savedScale) ? savedScale : 100;
    localStorage.setItem('status-blocked-scale', String(this.selectedScale));
    this.addText(38, 96, 'WINDOW SCALE', { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: '#173a32' });
    this.button(166, 98, '−', () => this.shiftScale(-1)); this.scaleText = this.addText(218, 98, `${this.selectedScale}%`, { fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#168276', fontStyle: 'bold' }).setOrigin(0.5);
    this.button(270, 98, '+', () => this.shiftScale(1));
    this.addText(66, 129, 'WINDOW MODE', { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: '#173a32' });
    this.fullscreenButton = this.add.rectangle(224, 130, 110, 22, 0x168276).setStrokeStyle(1, 0x168276).setInteractive({ useHandCursor: true });
    this.fullscreenText = this.addText(224, 130, '', { fontFamily: 'Arial, sans-serif', fontSize: '9px', color: '#fff5db', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.fullscreenButton.on('pointerdown', () => this.scale.toggleFullscreen());
    this.fullscreenText.on('pointerdown', () => this.scale.toggleFullscreen());
    this.updateFullscreenLabel();
    this.scale.on('enterfullscreen', this.updateFullscreenLabel, this);
    this.scale.on('leavefullscreen', this.updateFullscreenLabel, this);
    this.addText(192, 157, 'Scale presets resize the game window; fullscreen fits the display.', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#52715a', align: 'center', wordWrap: { width: 300 } }).setOrigin(0.5);
    this.button(192, 185, 'BACK', () => this.returnBack());
    this.input.keyboard?.on('keydown-ESC', () => this.returnBack());
    this.input.keyboard?.on('keydown-F', () => { this.scale.toggleFullscreen(); });
    this.applyScale();
  }
  private shiftScale(delta: number): void {
    const index = SCALES.indexOf(this.selectedScale);
    this.selectedScale = SCALES[(index + delta + SCALES.length) % SCALES.length];
    localStorage.setItem('status-blocked-scale', String(this.selectedScale));
    this.scaleText?.setText(`${this.selectedScale}%`);
    this.applyScale();
  }
  private updateFullscreenLabel(): void {
    this.fullscreenText?.setText(this.scale.isFullscreen ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN');
    this.fullscreenButton?.setFillStyle(this.scale.isFullscreen ? 0xe66c4e : 0x168276);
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
    const rect = this.add.rectangle(x, y, 56, 20, 0xe6a839).setStrokeStyle(1, 0xfff5db).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#173a32', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => rect.setFillStyle(0xf4c95c)); rect.on('pointerout', () => rect.setFillStyle(0xe6a839)); rect.on('pointerdown', action); text.on('pointerdown', action);
  }
}
