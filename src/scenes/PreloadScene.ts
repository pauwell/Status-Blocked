import Phaser from 'phaser';

export class PreloadScene extends Phaser.Scene {
  constructor() { super('PreloadScene'); }
  preload(): void {
    this.load.spritesheet('floor', '/assets/tilesets/office.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('props', '/assets/sprites/office_props.png', { frameWidth: 32, frameHeight: 24 });
    for (const name of ['player', 'mina', 'jules', 'ash']) {
      this.load.spritesheet(name, `/assets/sprites/${name}.png`, { frameWidth: 24, frameHeight: 32 });
    }
  }
  create(): void {
    for (const key of ['floor', 'props', 'player', 'mina', 'jules', 'ash']) {
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.scene.start('MainMenuScene');
  }
}
