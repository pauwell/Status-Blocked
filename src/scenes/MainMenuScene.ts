import Phaser from 'phaser';
import { SaveSystem } from '../systems/SaveSystem';

export class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, fontFamily: 'Segoe UI, Arial, sans-serif', resolution: 4 });
  }
  create(): void {
    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cameras.main.setBackgroundColor('#1e2827');
    this.add.rectangle(192, 108, 344, 184, 0x2b3932).setStrokeStyle(1, 0x788876);
    this.add.rectangle(192, 53, 342, 42, 0x35463c);
    this.add.rectangle(192, 75, 342, 2, 0xc89258);
    this.addText(28, 19, 'ATLAZIAN   /   INTERNAL DELIVERY', { fontSize: '8px', color: '#e5c08b', fontStyle: 'bold', letterSpacing: 1 }).setOrigin(0, 0);
    this.addText(192, 51, 'STATUS: BLOCKED', { fontSize: '22px', color: '#f8f2e3', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 98, 'A tiny feature. Five systems. Five working days\nof paperwork before anyone sees a button.', { fontSize: '9px', color: '#d8d8c6', align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.add.rectangle(192, 122, 300, 1, 0x64776b);
    this.menuButton(192, 138, 'START A NEW WEEK', () => { SaveSystem.clear(); this.scene.start('OfficeScene', { resume: false }); });
    if (SaveSystem.hasSave()) this.menuButton(192, 158, 'CONTINUE SAVED WEEK', () => { this.scene.start('OfficeScene', { resume: true }); });
    this.menuButton(192, 178, 'OPTIONS', () => { this.scene.start('OptionsScene', { returnTo: 'MainMenuScene' }); });
    this.addText(192, 190, 'WASD / ARROWS MOVE     E / SPACE INTERACT     ESC PAUSE', { fontSize: '7px', color: '#d3d9c7' }).setOrigin(0.5);
  }
  private menuButton(x: number, y: number, label: string, action: () => void): void {
    const primary = label.includes('NEW');
    const fill = primary ? 0xd3a05f : 0x42594a;
    const bg = this.add.rectangle(x, y, 150, 17, fill).setStrokeStyle(1, primary ? 0xe9c490 : 0x809383).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontSize: '9px', color: primary ? '#27342c' : '#f8f2e3', fontStyle: 'bold' }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(primary ? 0xe1b578 : 0x587464)); bg.on('pointerout', () => bg.setFillStyle(fill)); bg.on('pointerdown', action); text.setInteractive({ useHandCursor: true }).on('pointerdown', action);
  }
}
