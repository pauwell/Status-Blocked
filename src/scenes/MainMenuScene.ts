import Phaser from 'phaser';

const COLORS = { cream: '#e9f1e8', muted: '#b7cec9', accent: '#72d0c1', dark: '#19282d', panel: '#29434a', line: '#56a99f' };

export class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, resolution: 4 });
  }
  create(): void {
    this.cameras.main.setViewport(0, 0, 768, 432).setZoom(2).setScroll(-192, -108);
    this.cameras.main.setBackgroundColor('#202b30');
    this.add.rectangle(192, 108, 344, 184, 0x233339).setStrokeStyle(2, 0x56a99f);
    this.add.rectangle(192, 54, 344, 36, 0x29434a);
    this.addText(26, 19, 'ATLazian / INTERNAL DELIVERY', { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: COLORS.muted, letterSpacing: 1 }).setOrigin(0, 0);
    this.addText(192, 54, 'STATUS: BLOCKED', { fontFamily: 'Arial, sans-serif', fontSize: '22px', color: COLORS.cream, fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 84, 'A tiny feature. Five systems. Four business days\nof paperwork before anyone sees a button.', { fontFamily: 'Arial, sans-serif', fontSize: '11px', color: COLORS.muted, align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.add.rectangle(192, 125, 310, 1, 0x56a99f);
    this.menuButton(192, 143, 'START THE DAY', () => { this.scene.start('OfficeScene'); });
    this.menuButton(192, 165, 'OPTIONS', () => { this.scene.start('OptionsScene', { returnTo: 'MainMenuScene' }); });
    this.addText(192, 190, 'WASD / ARROWS MOVE     E / SPACE INTERACT     ESC PAUSE', { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: COLORS.muted }).setOrigin(0.5);
  }
  private menuButton(x: number, y: number, label: string, action: () => void): void {
    const bg = this.add.rectangle(x, y, 132, 18, 0x365e59).setStrokeStyle(1, 0x72d0c1).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontFamily: 'Arial, sans-serif', fontSize: '10px', color: COLORS.cream, fontStyle: 'bold' }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(0x47766e)); bg.on('pointerout', () => bg.setFillStyle(0x365e59)); bg.on('pointerdown', action); text.setInteractive().on('pointerdown', action);
  }
}
