import Phaser from 'phaser';
import { SaveSystem } from '../systems/SaveSystem';

export class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, resolution: 4 });
  }
  create(): void {
    this.cameras.main.setViewport(0, 0, 768, 432).setZoom(2).setScroll(-192, -108);
    this.cameras.main.setBackgroundColor('#245241');
    this.add.rectangle(192, 108, 344, 184, 0xf7eccb).setStrokeStyle(3, 0xe66c4e);
    this.add.rectangle(192, 54, 344, 36, 0x285d4f);
    this.addText(26, 19, 'ATLazian / INTERNAL DELIVERY', { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: '#285d4f', letterSpacing: 1 }).setOrigin(0, 0);
    this.addText(192, 54, 'STATUS: BLOCKED', { fontFamily: 'Arial, sans-serif', fontSize: '22px', color: '#fff5db', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 84, 'A tiny feature. Five systems. Five working days\nof paperwork before anyone sees a button.', { fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#35584a', align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.add.rectangle(192, 125, 310, 2, 0xe6a839);
    this.menuButton(192, 138, 'START A NEW WEEK', () => { SaveSystem.clear(); this.scene.start('OfficeScene', { resume: false }); });
    if (SaveSystem.hasSave()) this.menuButton(192, 158, 'CONTINUE SAVED WEEK', () => { this.scene.start('OfficeScene', { resume: true }); });
    this.menuButton(192, 178, 'OPTIONS', () => { this.scene.start('OptionsScene', { returnTo: 'MainMenuScene' }); });
    this.addText(192, 196, 'WASD / ARROWS MOVE     E / SPACE INTERACT     ESC PAUSE', { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#35584a' }).setOrigin(0.5);
  }
  private menuButton(x: number, y: number, label: string, action: () => void): void {
    const fill = label.includes('NEW') ? 0xe66c4e : label.includes('OPTIONS') ? 0xe6a839 : 0x168276;
    const textColor = label.includes('OPTIONS') ? '#173a32' : '#fff5db';
    const bg = this.add.rectangle(x, y, 132, 18, fill).setStrokeStyle(1, 0xfff5db).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: textColor, fontStyle: 'bold' }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(label.includes('NEW') ? 0xf18460 : label.includes('OPTIONS') ? 0xf4c95c : 0x219b89)); bg.on('pointerout', () => bg.setFillStyle(fill)); bg.on('pointerdown', action); text.setInteractive().on('pointerdown', action);
  }
}
