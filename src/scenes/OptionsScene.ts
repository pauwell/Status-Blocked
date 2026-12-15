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
    return this.add.text(x, y, text, { ...style, fontFamily: 'Segoe UI, Arial, sans-serif', resolution: 4 });
  }
  init(data: { returnTo?: string }): void { this.returnTo = data.returnTo ?? 'MainMenuScene'; }
  create(): void {
    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cameras.main.setBackgroundColor('#1e2827');
    this.add.rectangle(192, 108, 342, 178, 0x2b3932).setStrokeStyle(1, 0x788876);
    this.addText(192, 39, 'DISPLAY / OPTIONS', { fontSize: '17px', color: '#f8f2e3', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 62, 'Render: 1536 × 864 · window size adjusts separately', { fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '9px', color: '#c4c6b5' }).setOrigin(0.5);
    const savedScale = Number(localStorage.getItem('status-blocked-scale') ?? 100);
    this.selectedScale = SCALES.includes(savedScale) ? savedScale : 100;
    localStorage.setItem('status-blocked-scale', String(this.selectedScale));
    this.addText(38, 96, 'WINDOW SCALE', { fontSize: '10px', color: '#f2eddd' });
    this.button(166, 98, '−', () => this.shiftScale(-1)); this.scaleText = this.addText(218, 98, `${this.selectedScale}%`, { fontSize: '12px', color: '#e5c08b', fontStyle: 'bold' }).setOrigin(0.5);
    this.button(270, 98, '+', () => this.shiftScale(1));
    this.addText(38, 125, 'WINDOW MODE', { fontSize: '10px', color: '#f2eddd' });
    this.fullscreenButton = this.add.rectangle(222, 130, 112, 20, 0x42594a).setStrokeStyle(1, 0x809383).setInteractive({ useHandCursor: true });
    this.fullscreenText = this.addText(222, 130, '', { fontSize: '9px', color: '#fffaf0', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.fullscreenButton.on('pointerdown', () => this.scale.toggleFullscreen());
    this.fullscreenText.on('pointerdown', () => this.scale.toggleFullscreen());
    this.updateFullscreenLabel();
    this.scale.on('enterfullscreen', this.updateFullscreenLabel, this);
    this.scale.on('leavefullscreen', this.updateFullscreenLabel, this);
    this.addText(192, 157, 'Window scale adjusts display size; fullscreen fits the display.', { fontSize: '8px', color: '#d8d8c6', align: 'center', wordWrap: { width: 300 } }).setOrigin(0.5);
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
    this.fullscreenButton?.setFillStyle(this.scale.isFullscreen ? 0x9c5e47 : 0x42594a);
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
    const rect = this.add.rectangle(x, y, 48, 18, 0xd3a05f).setStrokeStyle(1, 0xe9c490).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontSize: '11px', color: '#26372e', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => rect.setFillStyle(0xe1b578)); rect.on('pointerout', () => rect.setFillStyle(0xd3a05f)); rect.on('pointerdown', action); text.on('pointerdown', action);
  }
}
