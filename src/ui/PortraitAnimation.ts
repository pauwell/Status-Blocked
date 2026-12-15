import Phaser from 'phaser';

/** Subtle non-random speaking rhythm shared by worker and tutorial portraits. */
export class PortraitAnimation {
  private readonly timer: Phaser.Time.TimerEvent;
  private index = 0;
  private readonly sequence = [0, 1, 2, 1, 0, 1, 3, 0, 2, 1, 0, 0];
  private readonly baseY: number;

  constructor(scene: Phaser.Scene, private readonly portrait: Phaser.GameObjects.Sprite) {
    this.baseY = portrait.y;
    this.timer = scene.time.addEvent({ delay: 170, loop: true, callback: () => {
      this.index = (this.index + 1) % this.sequence.length;
      this.portrait.setFrame(this.sequence[this.index]);
      this.portrait.y = this.baseY - (this.index === 2 || this.index === 8 ? 1 : 0);
      this.portrait.setAngle(this.index === 5 ? -1 : this.index === 9 ? 1 : 0);
    } });
  }

  destroy(): void { this.timer.remove(false); }
}
