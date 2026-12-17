import Phaser from 'phaser';
import { PortraitAnimation } from './PortraitAnimation';
import { audioManager } from '../systems/AudioManager';
import { UI_COLORS } from './UiTheme';

export interface TutorialPage {
  title: string;
  text: string;
}

/** A screen-space conversation with the office coordinator; no campaign state lives here. */
export class TutorialDialogue {
  private readonly container: Phaser.GameObjects.Container;
  private readonly pageTitle: Phaser.GameObjects.Text;
  private readonly body: Phaser.GameObjects.Text;
  private readonly pageIndicator: Phaser.GameObjects.Text;
  private readonly nextLabel: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Sprite;
  private readonly speakingAnimation: PortraitAnimation;
  private pageIndex = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly pages: TutorialPage[],
    private readonly onDone: () => void,
    private readonly onSkip: () => void,
  ) {
    scene.input.setDefaultCursor('default');
    this.container = scene.add.container(0, 0).setDepth(3000);
    const shade = scene.add.rectangle(192, 108, 384, 216, UI_COLORS.backdrop, 0.58).setInteractive({ useHandCursor: true });
    const shadow = scene.add.rectangle(157, 170, 294, 80, UI_COLORS.backdrop, 0.35).setOrigin(0.5);
    const panel = scene.add.rectangle(154, 166, 292, 80, UI_COLORS.surface).setStrokeStyle(2, UI_COLORS.border);
    shade.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const bounds = panel.getBounds();
      if (pointer.worldX < bounds.left || pointer.worldX > bounds.right || pointer.worldY < bounds.top || pointer.worldY > bounds.bottom) this.skip();
    });
    const accent = scene.add.rectangle(11, 166, 5, 76, UI_COLORS.blue);
    const rule = scene.add.rectangle(153, 183, 270, 1, UI_COLORS.border);
    const name = scene.add.text(23, 130, 'BROVO  /  OFFICE COORDINATOR', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#1868db', resolution: 4,
    });
    this.pageTitle = scene.add.text(23, 143, '', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#172b4d', resolution: 4,
    });
    this.body = scene.add.text(23, 159, '', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '8px', color: '#44546f', lineSpacing: 2,
      wordWrap: { width: 260 }, resolution: 4,
    });
    this.pageIndicator = scene.add.text(24, 190, '', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', color: '#626f86', resolution: 4,
    });
    const skip = scene.add.rectangle(142, 194, 54, 15, UI_COLORS.neutral).setStrokeStyle(1, UI_COLORS.borderStrong).setInteractive({ useHandCursor: true });
    const skipLabel = scene.add.text(142, 194, 'SKIP', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#172b4d', resolution: 4,
    }).setOrigin(0.5);
    const next = scene.add.rectangle(226, 194, 96, 15, UI_COLORS.blue).setInteractive({ useHandCursor: true });
    this.nextLabel = scene.add.text(226, 194, '', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#ffffff', resolution: 4,
    }).setOrigin(0.5);
    const close = scene.add.text(288, 130, '×', {
      fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#626f86', resolution: 4,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    skip.on('pointerdown', () => this.skip());
    next.on('pointerdown', () => this.advance());
    close.on('pointerdown', () => this.skip());
    skip.on('pointerover', () => skip.setFillStyle(UI_COLORS.neutralHover));
    skip.on('pointerout', () => skip.setFillStyle(UI_COLORS.neutral));
    next.on('pointerover', () => next.setFillStyle(UI_COLORS.blueHover));
    next.on('pointerout', () => next.setFillStyle(UI_COLORS.blue));
    // Position from the bottom-right edge, so Brovo appears to lean into the screen.
    this.portrait = scene.add.sprite(384, 216, 'tutorial-guide', 0).setOrigin(1, 1).setScale(1.35);
    this.speakingAnimation = new PortraitAnimation(scene, this.portrait);
    this.container.add([shade, shadow, panel, accent, rule, name, this.pageTitle, this.body, this.pageIndicator, skip, skipLabel, next, this.nextLabel, close, this.portrait]);
    this.renderPage();
  }

  advance(): void {
    if (this.pageIndex + 1 < this.pages.length) {
      audioManager.playSfx('pageTurn');
      this.pageIndex += 1;
      this.renderPage();
    } else {
      audioManager.playSfx('confirm');
      this.destroy();
      this.onDone();
    }
  }

  skip(): void {
    audioManager.playSfx('panelClose');
    this.destroy();
    this.onSkip();
  }

  destroy(): void {
    this.speakingAnimation.destroy();
    this.container.destroy(true);
  }

  private renderPage(): void {
    const page = this.pages[this.pageIndex];
    this.pageTitle.setText(page.title);
    this.body.setText(page.text);
    this.pageIndicator.setText(`${this.pageIndex + 1} / ${this.pages.length}`);
    this.nextLabel.setText(this.pageIndex + 1 < this.pages.length ? 'NEXT  [ENTER]' : 'GOT IT  [ENTER]');
  }
}
