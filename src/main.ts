import Phaser from 'phaser';
import './style.css';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { OfficeScene } from './scenes/OfficeScene';
import { OptionsScene } from './scenes/OptionsScene';

const shell = document.querySelector<HTMLElement>('#game-shell');
const MANUAL_SCALES = [75, 100, 125, 150, 200];
type DisplayScale = number | 'auto';
const readDisplayScale = (): DisplayScale => {
  const saved = localStorage.getItem('status-blocked-scale');
  if (saved === null || saved === 'auto') return 'auto';
  // Older builds wrote 100% just by opening Options, so treat an unmarked 100 as the old default.
  if (saved === '100' && localStorage.getItem('status-blocked-scale-explicit') !== 'true') return 'auto';
  const scale = Number(saved);
  return MANUAL_SCALES.includes(scale) ? scale : 'auto';
};
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1536,
  height: 864,
  backgroundColor: '#1e2827',
  pixelArt: false,
  antialias: true,
  roundPixels: true,
  render: { antialias: true, pixelArt: false, roundPixels: true },
  scale: { mode: Phaser.Scale.NONE, width: 1536, height: 864, fullscreenTarget: shell ?? undefined },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, PreloadScene, MainMenuScene, OfficeScene, OptionsScene],
});

const applyScale = (scale: DisplayScale) => {
  if (!shell) return;
  const maxWidth = Math.max(280, window.innerWidth - 36);
  const maxHeight = Math.max(158, window.innerHeight - 36);
  const fitWidth = Math.min(maxWidth, maxHeight * 16 / 9);
  const targetWidth = scale === 'auto' ? fitWidth : 768 * scale / 100;
  shell.style.width = `${Math.min(targetWidth, fitWidth)}px`;
  shell.style.maxWidth = `${fitWidth}px`;
  if (game.isBooted) game.scale.refresh();
};
window.addEventListener('display-scale', (event) => applyScale((event as CustomEvent<DisplayScale>).detail));
window.addEventListener('resize', () => applyScale(readDisplayScale()));
applyScale(readDisplayScale());
game.events.once('ready', () => applyScale(readDisplayScale()));

window.addEventListener('beforeunload', () => game.destroy(true));
