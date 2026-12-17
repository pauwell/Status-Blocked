import Phaser from 'phaser';
import { audioManager } from '../systems/AudioManager';
import { UI_COLORS } from '../ui/UiTheme';

const SCALES: Array<number | 'auto'> = [75, 100, 'auto', 125, 150, 200];

export class OptionsScene extends Phaser.Scene {
  private returnTo = 'MainMenuScene';
  private scaleText?: Phaser.GameObjects.Text;
  private fullscreenText?: Phaser.GameObjects.Text;
  private fullscreenButton?: Phaser.GameObjects.Rectangle;
  private selectedScale: number | 'auto' = 'auto';
  constructor() { super('OptionsScene'); }
  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, fontFamily: 'Segoe UI, Arial, sans-serif', resolution: 4 });
  }
  init(data: { returnTo?: string }): void { this.returnTo = data.returnTo ?? 'MainMenuScene'; }
  create(): void {
    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cameras.main.setBackgroundColor(UI_COLORS.backdrop);
    this.add.rectangle(192, 108, 352, 198, UI_COLORS.surface).setStrokeStyle(1, UI_COLORS.border);
    this.addText(192, 25, 'DISPLAY / OPTIONS', { fontSize: '16px', color: '#172b4d', fontStyle: 'bold' }).setOrigin(0.5);
    this.addText(192, 43, 'AUTO fits the window · choose a preset to set size', { fontSize: '8px', color: '#626f86' }).setOrigin(0.5);
    this.add.rectangle(192, 52, 312, 1, UI_COLORS.border);
    const savedScale = localStorage.getItem('status-blocked-scale');
    const isLegacyDefault = savedScale === '100' && localStorage.getItem('status-blocked-scale-explicit') !== 'true';
    this.selectedScale = isLegacyDefault ? 'auto' : SCALES.find((scale) => String(scale) === savedScale) ?? 'auto';
    this.addText(38, 63, 'WINDOW SCALE', { fontSize: '9px', color: '#172b4d' });
    this.button(196, 66, '−', () => this.shiftScale(-1));
    this.scaleText = this.addText(240, 66, this.scaleLabel(), { fontSize: '11px', color: '#1868db', fontStyle: 'bold' }).setOrigin(0.5);
    this.button(284, 66, '+', () => this.shiftScale(1));
    this.addText(38, 88, 'WINDOW MODE', { fontSize: '9px', color: '#172b4d' });
    this.fullscreenButton = this.add.rectangle(250, 90, 112, 19, UI_COLORS.neutral).setStrokeStyle(1, UI_COLORS.border).setInteractive({ useHandCursor: true });
    this.fullscreenText = this.addText(250, 90, '', { fontSize: '8px', color: '#172b4d', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.fullscreenButton.on('pointerdown', () => this.scale.toggleFullscreen());
    this.fullscreenText.on('pointerdown', () => this.scale.toggleFullscreen());
    this.updateFullscreenLabel();
    this.scale.on('enterfullscreen', this.updateFullscreenLabel, this);
    this.scale.on('leavefullscreen', this.updateFullscreenLabel, this);
    this.add.rectangle(192, 104, 312, 1, UI_COLORS.border);
    this.volumeSlider(119, 'MUSIC', audioManager.musicVolume, (volume) => audioManager.setMusicVolume(volume));
    this.volumeSlider(143, 'SOUND EFFECTS', audioManager.effectsVolume, (volume) => audioManager.setEffectsVolume(volume));
    this.addText(38, 163, 'MASTER AUDIO', { fontSize: '9px', color: '#172b4d' });
    const muteButton = this.add.rectangle(250, 165, 112, 19, audioManager.isMuted ? UI_COLORS.blueTint : UI_COLORS.neutral).setStrokeStyle(1, UI_COLORS.border).setInteractive({ useHandCursor: true });
    const muteText = this.addText(250, 165, audioManager.isMuted ? 'UNMUTE ALL' : 'MUTE ALL', { fontSize: '8px', color: '#172b4d', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const toggleMute = () => { const muted = !audioManager.isMuted; audioManager.setMuted(muted); muteText.setText(muted ? 'UNMUTE ALL' : 'MUTE ALL'); muteButton.setFillStyle(muted ? UI_COLORS.blueTint : UI_COLORS.neutral); if (!muted) audioManager.playSfx('uiClick'); };
    muteButton.on('pointerdown', toggleMute); muteText.on('pointerdown', toggleMute);
    muteText.setText(audioManager.isMuted ? 'UNMUTE ALL' : 'MUTE ALL');
    this.addText(192, 181, 'Drag a slider or click its track · levels save automatically', { fontSize: '7px', color: '#626f86' }).setOrigin(0.5);
    this.button(192, 196, 'BACK', () => this.returnBack());
    this.input.keyboard?.on('keydown-ESC', () => this.returnBack());
    this.input.keyboard?.on('keydown-F', () => { this.scale.toggleFullscreen(); });
    this.applyScale();
  }
  private volumeSlider(y: number, label: string, initial: number, setVolume: (volume: number) => void): void {
    const startX = 174;
    const endX = 290;
    const width = endX - startX;
    this.addText(38, y - 5, label, { fontSize: '9px', color: '#172b4d' });
    const track = this.add.rectangle((startX + endX) / 2, y, width, 9, UI_COLORS.neutral).setStrokeStyle(1, UI_COLORS.borderStrong).setInteractive({ useHandCursor: true });
    const fill = this.add.rectangle(startX, y, 1, 3, UI_COLORS.blue).setOrigin(0, 0.5);
    const knob = this.add.circle(startX, y, 5, UI_COLORS.blue).setStrokeStyle(1, UI_COLORS.surface).setInteractive({ useHandCursor: true, draggable: true });
    const valueText = this.addText(326, y - 5, '0%', { fontSize: '8px', color: '#1868db', fontStyle: 'bold' }).setOrigin(0.5, 0);
    const update = (value: number) => {
      const volume = Math.min(1, Math.max(0, value));
      const knobX = startX + width * volume;
      knob.setX(knobX);
      fill.setSize(Math.max(1, width * volume), 3);
      valueText.setText(`${Math.round(volume * 100)}%`);
      setVolume(volume);
    };
    track.on('pointerdown', (pointer: Phaser.Input.Pointer) => update((pointer.worldX - startX) / width));
    this.input.setDraggable(knob);
    knob.on('drag', (_pointer: Phaser.Input.Pointer, dragX: number) => update((dragX - startX) / width));
    update(initial);
  }
  private shiftScale(delta: number): void {
    const index = SCALES.indexOf(this.selectedScale);
    this.selectedScale = SCALES[(index + delta + SCALES.length) % SCALES.length];
    localStorage.setItem('status-blocked-scale', String(this.selectedScale));
    localStorage.setItem('status-blocked-scale-explicit', 'true');
    this.scaleText?.setText(this.scaleLabel());
    this.applyScale();
  }
  private scaleLabel(): string { return this.selectedScale === 'auto' ? 'AUTO' : `${this.selectedScale}%`; }
  private updateFullscreenLabel(): void {
    this.fullscreenText?.setText(this.scale.isFullscreen ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN');
    this.fullscreenButton?.setFillStyle(this.scale.isFullscreen ? UI_COLORS.blueTint : UI_COLORS.neutral);
  }
  private applyScale(): void { window.dispatchEvent(new CustomEvent<number | 'auto'>('display-scale', { detail: this.selectedScale })); }
  private returnBack(): void {
    if (this.returnTo === 'OfficeScene') {
      this.scene.stop();
      this.scene.resume('OfficeScene');
      return;
    }
    this.scene.start(this.returnTo);
  }
  private button(x: number, y: number, label: string, action: () => void): void {
    const rect = this.add.rectangle(x, y, 48, 18, UI_COLORS.blue).setStrokeStyle(1, UI_COLORS.blueHover).setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, { fontSize: '11px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => rect.setFillStyle(UI_COLORS.blueHover)); rect.on('pointerout', () => rect.setFillStyle(UI_COLORS.blue)); rect.on('pointerdown', action); text.on('pointerdown', action);
  }
}
