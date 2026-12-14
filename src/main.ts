import Phaser from 'phaser';
import './style.css';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { OfficeScene } from './scenes/OfficeScene';
import { OptionsScene } from './scenes/OptionsScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 384,
  height: 216,
  backgroundColor: '#22241f',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  render: { antialias: false, pixelArt: true, roundPixels: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 384, height: 216 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, PreloadScene, MainMenuScene, OfficeScene, OptionsScene],
});

const shell = document.querySelector<HTMLElement>('#game-shell');
const applyScale = (scale: number) => {
  if (!shell) return;
  shell.style.width = `${Math.min(96, scale)}vw`;
  shell.style.maxWidth = `calc(${Math.min(96, scale)}vh * 16 / 9)`;
};
window.addEventListener('display-scale', (event) => applyScale((event as CustomEvent<number>).detail));
window.addEventListener('resize', () => applyScale(Number(localStorage.getItem('status-blocked-scale') ?? 100)));
applyScale(Number(localStorage.getItem('status-blocked-scale') ?? 100));

window.addEventListener('beforeunload', () => game.destroy(true));
