import Phaser from 'phaser';
import { PortraitAnimation } from './PortraitAnimation';
import { audioManager } from '../systems/AudioManager';
import { UI_COLORS } from './UiTheme';

export interface WorkerChoice {
  label: string;
  action: () => void;
  tone?: 'good' | 'bad' | 'plain';
}

/** A keyboard- and mouse-operable conversation over the office, matching Brovo's dialogue. */
export class WorkerDialogue {
  private readonly container: Phaser.GameObjects.Container;
  private readonly speakingAnimation: PortraitAnimation;
  private readonly rows: Array<{ background: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }> = [];
  private readonly indicator: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Sprite;
  private selected = 0;
  private destroyed = false;
  private readonly pageSize = 3;

  constructor(
    scene: Phaser.Scene,
    name: string,
    role: string,
    portraitKey: string,
    line: string,
    private readonly choices: WorkerChoice[],
    private readonly onChoose: (choice: WorkerChoice) => void,
    private readonly onClose: () => void,
  ) {
    scene.input.setDefaultCursor('default');
    this.container = scene.add.container(0, 0).setDepth(3000);
    const shade = scene.add.rectangle(192, 108, 384, 216, UI_COLORS.backdrop, 0.58).setInteractive({ useHandCursor: true });
    const shadow = scene.add.rectangle(157, 152, 294, 116, UI_COLORS.backdrop, 0.35);
    const panel = scene.add.rectangle(154, 148, 292, 116, UI_COLORS.surface).setStrokeStyle(2, UI_COLORS.border);
    shade.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const bounds = panel.getBounds();
      if (pointer.worldX < bounds.left || pointer.worldX > bounds.right || pointer.worldY < bounds.top || pointer.worldY > bounds.bottom) this.close();
    });
    const accent = scene.add.rectangle(11, 148, 5, 112, UI_COLORS.blue);
    const speaker = scene.add.text(23, 96, `${name.toUpperCase()}  /  ${role.toUpperCase()}`, {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#1868db', resolution: 4,
    });
    const speech = scene.add.text(23, 108, line, {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '8px', color: '#172b4d', lineSpacing: 1,
      wordWrap: { width: 250 }, resolution: 4,
    });
    const rule = scene.add.rectangle(153, 146, 270, 1, UI_COLORS.border);
    this.indicator = scene.add.text(24, 194, '', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '6px', color: '#626f86', resolution: 4,
    });
    this.portrait = scene.add.sprite(384, 216, portraitKey, 0).setOrigin(1, 1).setScale(1.35);
    const close = scene.add.text(278, 96, '× CLOSE', {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#626f86', resolution: 4,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => this.close());
    this.container.add([shade, shadow, panel, accent, speaker, speech, rule, this.indicator, close, this.portrait]);
    for (let index = 0; index < this.pageSize; index++) {
      const y = 155 + index * 14;
      const background = scene.add.rectangle(153, y, 264, 12, UI_COLORS.neutral).setInteractive({ useHandCursor: true });
      const label = scene.add.text(26, y, '', {
        fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#172b4d', resolution: 4,
      }).setOrigin(0, 0.5);
      background.on('pointerover', () => { this.selected = this.pageStart + index; this.renderChoices(); });
      background.on('pointerdown', () => this.choose(this.pageStart + index));
      this.container.add([background, label]);
      this.rows.push({ background, label });
    }
    this.speakingAnimation = new PortraitAnimation(scene, this.portrait);
    this.renderChoices();
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.repeat) return false;
    if (event.key === 'Escape') { this.close(); return true; }
    if (event.key === 'ArrowDown' || event.key.toLowerCase() === 's') { this.move(1); return true; }
    if (event.key === 'ArrowUp' || event.key.toLowerCase() === 'w') { this.move(-1); return true; }
    if (event.key === 'Enter' || event.code === 'Space') { this.choose(this.selected); return true; }
    if (/^[1-3]$/.test(event.key)) { this.choose(this.pageStart + Number(event.key) - 1); return true; }
    return false;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.speakingAnimation.destroy();
    this.container.destroy(true);
  }

  private get pageStart(): number { return Math.floor(this.selected / this.pageSize) * this.pageSize; }

  private move(delta: number): void {
    this.selected = (this.selected + delta + this.choices.length) % this.choices.length;
    this.renderChoices();
  }

  private choose(index: number): void {
    const choice = this.choices[index];
    if (!choice) return;
    audioManager.playSfx('confirm');
    this.destroy();
    this.onChoose(choice);
  }

  private close(): void {
    audioManager.playSfx('panelClose');
    this.destroy();
    this.onClose();
  }

  private renderChoices(): void {
    const start = this.pageStart;
    this.rows.forEach((row, index) => {
      const choice = this.choices[start + index];
      row.background.setVisible(!!choice).setActive(!!choice);
      row.label.setVisible(!!choice);
      if (!choice) { row.background.disableInteractive(); return; }
      if (!row.background.input?.enabled) row.background.setInteractive({ useHandCursor: true });
      const highlighted = start + index === this.selected;
      row.background.setFillStyle(highlighted ? UI_COLORS.blue : UI_COLORS.neutral);
      row.label.setColor(highlighted ? '#ffffff' : choice.tone === 'bad' ? '#ae2e24' : '#172b4d');
      row.label.setText(`${index + 1}. ${choice.label}`);
    });
    const page = Math.floor(start / this.pageSize) + 1;
    const pages = Math.ceil(this.choices.length / this.pageSize);
    this.indicator.setText(`↑↓ SELECT  ·  ENTER CHOOSE  ·  ESC CLOSE${pages > 1 ? `  ·  ${page}/${pages}` : ''}`);
  }
}
