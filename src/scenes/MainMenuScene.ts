import Phaser from 'phaser';

const COLORS = { cream: '#e6dfc9', muted: '#aaa58f', red: '#b94f3f', dark: '#20221d', panel: '#33352d', line: '#77745f' };

export class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenuScene'); }
  create(): void {
    this.cameras.main.setBackgroundColor('#22241f');
    this.add.rectangle(192, 108, 344, 184, 0x292b24).setStrokeStyle(2, 0x77745f);
    this.add.rectangle(192, 49, 344, 44, 0x38392f);
    this.add.text(18, 19, 'ATL\u0391ZIAN / INTERNAL DELIVERY', { fontFamily: 'monospace', fontSize: '9px', color: COLORS.muted, letterSpacing: 1 }).setOrigin(0, 0);
    this.add.text(192, 52, 'STATUS: BLOCKED', { fontFamily: 'monospace', fontSize: '25px', color: COLORS.cream, fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(192, 83, 'A tiny feature. Five systems. Four business days\nof paperwork before anyone sees a button.', { fontFamily: 'monospace', fontSize: '9px', color: COLORS.muted, align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.add.rectangle(192, 127, 310, 1, 0x77745f);
    this.menuButton(192, 146, 'START THE DAY', () => { this.scene.start('OfficeScene'); });
    this.menuButton(192, 169, 'OPTIONS', () => { this.scene.start('OptionsScene', { returnTo: 'MainMenuScene' }); });
    this.add.text(192, 195, 'WASD / ARROWS MOVE     E / SPACE INTERACT     ESC PAUSE', { fontFamily: 'monospace', fontSize: '7px', color: COLORS.muted }).setOrigin(0.5);
  }
  private menuButton(x: number, y: number, label: string, action: () => void): void {
    const bg = this.add.rectangle(x, y, 132, 17, 0x4a4b3b).setStrokeStyle(1, 0x85816a).setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, { fontFamily: 'monospace', fontSize: '9px', color: COLORS.cream, fontStyle: 'bold' }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(0x65634d)); bg.on('pointerout', () => bg.setFillStyle(0x4a4b3b)); bg.on('pointerdown', action); text.setInteractive().on('pointerdown', action);
  }
}
