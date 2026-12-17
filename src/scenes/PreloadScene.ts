import Phaser from 'phaser';

export class PreloadScene extends Phaser.Scene {
  constructor() { super('PreloadScene'); }
  preload(): void {
    const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;
    this.load.spritesheet('floor', assetUrl('assets/tilesets/office.png'), { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('props', assetUrl('assets/sprites/office_props.png'), { frameWidth: 32, frameHeight: 24 });
    this.load.spritesheet('ui-icons', assetUrl('assets/sprites/ui_icons.png'), { frameWidth: 8, frameHeight: 8 });
    this.load.spritesheet('tutorial-guide', assetUrl('assets/sprites/tutorial_guide.png'), { frameWidth: 64, frameHeight: 72 });
    for (const name of ['player', 'mina', 'jules', 'ash']) {
      this.load.spritesheet(name, assetUrl(`assets/sprites/${name}.png`), { frameWidth: 24, frameHeight: 32 });
    }
    for (const name of ['mina', 'jules', 'ash']) {
      this.load.spritesheet(`${name}-portrait`, assetUrl(`assets/sprites/${name}_portrait.png`), { frameWidth: 64, frameHeight: 72 });
    }
  }
  create(): void {
    for (const key of ['floor', 'props', 'ui-icons', 'tutorial-guide', 'player', 'mina', 'jules', 'ash', 'mina-portrait', 'jules-portrait', 'ash-portrait']) {
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.scene.start('MainMenuScene');
  }
}
