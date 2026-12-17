import Phaser from 'phaser';
import { SaveSystem } from '../systems/SaveSystem';
import { audioManager } from '../systems/AudioManager';
import { UI_COLORS } from '../ui/UiTheme';

export class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, fontFamily: 'Segoe UI, Arial, sans-serif', resolution: 4 });
  }
  create(): void {
    audioManager.start();
    window.addEventListener('pointerdown', () => audioManager.start(), { once: true });

    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cameras.main.setBackgroundColor(UI_COLORS.backdrop);
    this.add.rectangle(192, 108, 344, 184, UI_COLORS.surface).setStrokeStyle(1, UI_COLORS.border);
    this.add.rectangle(192, 53, 342, 42, UI_COLORS.navy);
    this.add.rectangle(192, 75, 342, 2, UI_COLORS.blue);
    this.addText(28, 19, 'ATLAZIAN   /   INTERNAL DELIVERY', { fontSize: '8px', color: '#1868db', fontStyle: 'bold', letterSpacing: 1 }).setOrigin(0, 0);
    this.addText(192, 51, 'STATUS: BLOCKED', { fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 98, 'A tiny feature. Five systems. Five working days\nof paperwork before anyone sees a button.', { fontSize: '9px', color: '#44546f', align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.add.rectangle(192, 122, 300, 1, UI_COLORS.border);
    this.menuButton(192, 136, 'START A NEW WEEK', () => { SaveSystem.clear(); this.scene.start('OfficeScene', { resume: false }); });
    if (SaveSystem.hasSave()) this.menuButton(192, 155, 'CONTINUE SAVED WEEK', () => { this.scene.start('OfficeScene', { resume: true }); });
    this.menuButton(192, 174, 'OPTIONS', () => { this.scene.start('OptionsScene', { returnTo: 'MainMenuScene' }); });
  }
  private menuButton(x: number, y: number, label: string, action: () => void): void {
    const primary = label.includes('NEW');
    const fill = primary ? UI_COLORS.blue : UI_COLORS.neutral;
    const bg = this.add.rectangle(x, y, 150, 17, fill).setStrokeStyle(1, primary ? UI_COLORS.blue : UI_COLORS.border).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontSize: '9px', color: primary ? '#ffffff' : '#172b4d', fontStyle: 'bold' }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(primary ? UI_COLORS.blueHover : UI_COLORS.neutralHover)); bg.on('pointerout', () => bg.setFillStyle(fill)); bg.on('pointerdown', () => { audioManager.playSfx('confirm'); action(); }); text.setInteractive({ useHandCursor: true }).on('pointerdown', () => { audioManager.playSfx('confirm'); action(); });
  }
}
