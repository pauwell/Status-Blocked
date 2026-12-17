import Phaser from 'phaser';
import { campaign, type EmployeeId } from '../systems/CampaignState';
import { SaveSystem } from '../systems/SaveSystem';
import { TutorialDialogue, type TutorialPage } from '../ui/TutorialDialogue';
import { WorkerDialogue } from '../ui/WorkerDialogue';
import { getWorkerAdvice } from '../systems/WorkerAdvice';
import { QuestLog } from '../ui/QuestLog';
import { AtlassianPortal } from '../ui/AtlassianPortal';
import { UI_COLORS } from '../ui/UiTheme';
import { nextStep, type GuidanceTarget } from '../systems/Guidance';
import { audioManager } from '../systems/AudioManager';

type Choice = { label: string; action: () => void; tone?: 'good' | 'bad' | 'plain' };
type Station = { x: number; y: number; label: string; action: () => void };
type Coworker = { id: EmployeeId; x: number; y: number; sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text; activityTween?: Phaser.Tweens.Tween };
const HUD_DEPTH = 1000;
const MODAL_DEPTH = 2000;

export class OfficeScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private stations: Station[] = [];
  private panelItems: Phaser.GameObjects.GameObject[] = [];
  private panelKeyHandler?: (event: KeyboardEvent) => void;
  private deliveryBar?: Phaser.GameObjects.Rectangle;
  private moraleBar?: Phaser.GameObjects.Rectangle;
  private clockLabel?: Phaser.GameObjects.Text;
  private dayLabel?: Phaser.GameObjects.Text;
  private nearby?: Station;
  private modalOpen = false;
  private lastReport = false;
  private tutorialStep = 0;
  private lastTutorialStep = 0;
  private tutorialDialogue?: TutorialDialogue;
  private tutorialKeyHandler?: (event: KeyboardEvent) => void;
  private workerDialogue?: WorkerDialogue;
  private workerKeyHandler?: (event: KeyboardEvent) => void;
  private questLog?: QuestLog;
  private portalHub?: AtlassianPortal;
  private objectiveMarker?: Phaser.GameObjects.Image;
  private objectiveLabel?: Phaser.GameObjects.Text;
  private resumeCampaign = false;
  private footstepElapsed = 0;
  private coworkers: Coworker[] = [];
  private transitionActive = false;
  private lunchObservedDay = 0;
  private lunchObservedMinutes = 0;
  private lunchHandledDay = 0;
  private lunchActive = false;
  private lunchReturnRequested = false;
  private lunchMotion: Promise<void> = Promise.resolve();

  constructor() { super('OfficeScene'); }

  init(data: { resume?: boolean }): void { this.resumeCampaign = data.resume ?? false; }

  create(): void {
    audioManager.start();
    const restored = this.resumeCampaign && SaveSystem.load(campaign);
    if (!restored) campaign.reset();
    const tutorial = restored ? SaveSystem.loadTutorial() : null;
    this.tutorialStep = tutorial?.step ?? (restored ? 6 : 0);
    this.lastTutorialStep = tutorial?.lastShown ?? this.tutorialStep;
    this.tutorialDialogue = undefined;
    this.tutorialKeyHandler = undefined;
    this.workerDialogue = undefined;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearPanel();
      this.questLog?.destroy();
      this.questLog = undefined;
      this.portalHub?.destroy();
      this.portalHub = undefined;
      if (this.tutorialKeyHandler) window.removeEventListener('keydown', this.tutorialKeyHandler, true);
      this.tutorialKeyHandler = undefined;
      this.tutorialDialogue?.destroy();
      this.tutorialDialogue = undefined;
      if (this.workerKeyHandler) window.removeEventListener('keydown', this.workerKeyHandler, true);
      this.workerKeyHandler = undefined;
      this.workerDialogue?.destroy();
      this.workerDialogue = undefined;
    });
    this.lastReport = false;
    this.panelItems = [];
    this.modalOpen = false;
    this.nearby = undefined;
    this.lunchObservedDay = campaign.day;
    this.lunchObservedMinutes = campaign.minutesRemaining;
    this.lunchHandledDay = campaign.minutesRemaining <= 240 ? campaign.day : 0;
    this.lunchActive = false;
    this.lunchReturnRequested = false;
    this.lunchMotion = Promise.resolve();
    this.cameras.main.setBackgroundColor('#dce5b5');
    this.anims.create({ key: 'walk', frames: this.anims.generateFrameNumbers('player', { start: 0, end: 3 }), frameRate: 7, repeat: -1 });
    for (const id of ['mina', 'jules', 'ash']) {
      this.anims.create({ key: `${id}-idle`, frames: this.anims.generateFrameNumbers(id, { start: 0, end: 1 }), frameRate: 2, repeat: -1 });
      this.anims.create({ key: `${id}-walk`, frames: this.anims.generateFrameNumbers(id, { start: 0, end: 3 }), frameRate: 7, repeat: -1 });
    }
    this.drawRoom();
    this.walls = this.physics.add.staticGroup();
    this.obstacles = this.physics.add.staticGroup();
    this.addWall(8, 108, 16, 216); this.addWall(376, 108, 16, 216);
    this.addWall(192, 8, 368, 16);
    // Leave a normal-width opening where the central exit is drawn.
    this.addWall(88, 210, 160, 12); this.addWall(296, 210, 160, 12);
    this.drawPropsAndTeam();
    this.addOfficeCollisions();
    this.player = this.physics.add.sprite(180, 177, 'player', 0).setDepth(this.feetDepth(177, 32)).setCollideWorldBounds(true).setBounce(0);
    this.player.body?.setSize(12, 13).setOffset(6, 18);
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.obstacles);
    this.physics.world.setBounds(0, 0, 384, 216);
    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E,SPACE,Q,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    this.createHud();
    this.createStations();
    this.createWayfinding();
    const shell = document.getElementById('game-shell');
    if (shell) this.questLog = new QuestLog(campaign, shell, (open) => {
      this.modalOpen = open;
      if (open) this.player.setVelocity(0);
    }, () => this.portalHub?.open());
    if (shell) this.portalHub = new AtlassianPortal(campaign, shell, {
      onOpenChange: (open) => {
        this.questLog?.setVisible(!open);
        this.modalOpen = open;
        if (open) this.player.setVelocity(0);
      },
      talk: (person) => this.openEmployee(person),
      openDayControls: () => this.openPause(),
      persist: () => { SaveSystem.save(campaign); this.refreshHud(); this.updateWayfinding(); },
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.transitionActive) return;
      if (this.tutorialDialogue || this.workerDialogue) return;
      if (event.key.toLowerCase() === 'p' && !this.modalOpen) this.portalHub?.open();
      if (!this.modalOpen && (event.key.toLowerCase() === 'e' || event.code === 'Space') && this.nearby) {
        audioManager.playSfx('terminal');
        this.nearby.action();
      }
      if (event.key.toLowerCase() === 'q' && !this.modalOpen) this.questLog?.setOpen(true);
      if (event.key.toLowerCase() === 't' && !this.modalOpen) this.showTutorialStep(true);
      if (event.key === 'Escape') { if (this.modalOpen) this.closePanel(); else this.openPause(); }
    });
    this.refreshHud();
    if (!restored && campaign.day === 1 && campaign.tick === 0) this.openTutorialIntro();
    else if (restored && (campaign.phase === 'End of Day' || campaign.minutesRemaining === 0)) this.endDay();
  }

  update(_time: number, delta: number): void {
    this.updateLunchRoutine();
    if (!this.player || this.modalOpen) { this.player?.setVelocity(0); this.footstepElapsed = 0; return; }
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    const up = this.cursors.up.isDown || this.keys.W.isDown;
    const down = this.cursors.down.isDown || this.keys.S.isDown;
    const speed = 75;
    this.player.setVelocity((Number(right) - Number(left)) * speed, (Number(down) - Number(up)) * speed);
    this.player.setDepth(this.feetDepth(this.player.y, this.player.displayHeight));
    if (this.player.body?.velocity.length()) {
      this.player.play('walk', true);
      this.footstepElapsed += delta;
      if (this.footstepElapsed >= 430) {
        audioManager.playSfx('footstep');
        this.footstepElapsed %= 430;
      }
    } else {
      this.player.anims.stop(); this.player.setFrame(0);
    }
    if (this.player.body?.velocity.x) this.player.setFlipX(this.player.body.velocity.x < 0);
    this.refreshHud();
    this.nearby = this.stations.reduce<Station | undefined>((closest, station) => {
      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, station.x, station.y);
      return distance < 27 && (!closest || distance < Phaser.Math.Distance.Between(this.player.x, this.player.y, closest.x, closest.y)) ? station : closest;
    }, undefined);
    this.updateWayfinding();
  }

  private updateLunchRoutine(): void {
    const remaining = campaign.minutesRemaining;
    if (campaign.day !== this.lunchObservedDay) {
      this.lunchObservedDay = campaign.day;
      this.lunchObservedMinutes = campaign.minutesPerDay;
      this.lunchHandledDay = remaining <= 240 ? campaign.day : 0;
    }
    if (this.lunchHandledDay !== campaign.day && remaining > 0 && ((this.lunchObservedMinutes > 240 && remaining <= 240) || remaining === 240)) {
      this.lunchHandledDay = campaign.day;
      this.lunchActive = true;
      audioManager.playSfx('lunchBell');
      this.lunchMotion = this.sendCoworkersToLunch();
    }
    if (this.lunchActive && !this.lunchReturnRequested && this.lunchObservedMinutes > 210 && remaining <= 210) {
      this.lunchActive = false;
      this.lunchReturnRequested = true;
      this.lunchMotion = this.lunchMotion.then(() => this.sendCoworkersBackToDesks());
    }
    this.lunchObservedMinutes = remaining;
  }

  private async sendCoworkersToLunch(): Promise<void> {
    const seats: Record<EmployeeId, [number, number]> = { mina: [245, 69], jules: [295, 69], ash: [345, 69] };
    await Promise.all(this.coworkers.map(async (coworker, index) => {
      const { id, sprite, label, y } = coworker;
      const [seatX, seatY] = seats[id];
      await this.wait(index * 240);
      sprite.play(`${id}-walk`, true);
      label.setAlpha(0);
      await this.moveCoworker(coworker, 160, y, 650);
      await this.moveCoworker(coworker, 160, 128, 520);
      await this.moveCoworker(coworker, 210, 128, 420);
      await this.moveCoworker(coworker, 230, 110, 420);
      await this.moveCoworker(coworker, seatX, seatY, 500);
      sprite.play(`${id}-idle`);
      coworker.activityTween = this.tweens.add({ targets: sprite, y: seatY - 2, duration: 540, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    }));
  }

  private async sendCoworkersBackToDesks(): Promise<void> {
    this.lunchReturnRequested = false;
    for (const coworker of this.coworkers) {
      coworker.activityTween?.stop();
      coworker.activityTween = undefined;
    }
    await Promise.all(this.coworkers.map(async (coworker, index) => {
      const { id, sprite, label, x, y } = coworker;
      await this.wait(index * 240);
      sprite.play(`${id}-walk`, true);
      await this.moveCoworker(coworker, 230, 110, 500);
      await this.moveCoworker(coworker, 210, 128, 420);
      await this.moveCoworker(coworker, 160, 128, 720);
      await this.moveCoworker(coworker, 160, y, 520);
      await this.moveCoworker(coworker, x, y, 650);
      sprite.play(`${id}-idle`);
      label.setAlpha(1);
    }));
  }

  private drawRoom(): void {
    for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) {
      const perimeter = y === 0 || y === 13 || x === 0 || x === 23;
      const verticalWall = x === 0 || x === 23;
      const verticalWindow = (y === 3 || y === 8) && verticalWall;
      const window = verticalWindow;
      const frame = window ? 3 : perimeter ? 2 : (x >= 8 && x <= 11) || (y >= 7 && y <= 9 && x >= 8 && x <= 21) ? 5 : (x + y) % 2 === 0 ? 0 : 1;
      const verticalSegment = verticalWall && y > 0 && y < 13;
      this.add.image(x * 16 + 8, y * 16 + 8, 'floor', frame).setAngle(verticalSegment ? 90 : 0).setDepth(-100);
    }
    // The light oak spine and cross-aisle are entirely walkable; furniture stays outside them.
    this.add.rectangle(160, 116, 64, 170, 0xe9d5a9, 0.24).setDepth(-96);
    this.add.rectangle(252, 128, 180, 34, 0xe9d5a9, 0.24).setDepth(-96);
    // A readable, timber-framed door sits in the opening; the player approaches from the room side.
    this.add.rectangle(192, 201, 40, 30, 0x365447).setStrokeStyle(2, 0xd8c391).setDepth(-78);
    this.add.rectangle(192, 202, 32, 25, 0x684633).setStrokeStyle(1, 0x3c3028).setDepth(-77);
    this.add.rectangle(192, 202, 26, 22, 0xa66e45).setStrokeStyle(1, 0x563c2e).setDepth(-76);
    this.add.rectangle(192, 196, 18, 7, 0x274c4c).setStrokeStyle(1, 0xd9bd83).setDepth(-75);
    this.add.rectangle(192, 196, 13, 3, 0x9bc7b2).setDepth(-74);
    this.add.rectangle(192, 208, 18, 8, 0x87583a).setStrokeStyle(1, 0x65432f).setDepth(-75);
    this.add.rectangle(202, 204, 3, 5, 0x514034).setDepth(-74);
    this.add.circle(202, 204, 1.5, 0xf0cd73).setDepth(-73);
    this.add.rectangle(192, 214, 44, 3, 0xe2c895).setStrokeStyle(1, 0x5d4935).setDepth(-72);
    this.add.rectangle(211, 186, 25, 9, 0x25453b).setStrokeStyle(1, 0xd8c391).setDepth(-74);
    this.addText(211, 186, 'EXIT', { fontSize: '5px', color: '#fff0c8', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-73);
    for (let y = 43; y < 194; y += 14) this.add.rectangle(160, y, 2, 5, 0xf9eed1, 0.45).setDepth(-95);
    for (let x = 190, y = 128; x < 330; x += 16) this.add.rectangle(x, y, 6, 1, 0xf9eed1, 0.4).setDepth(-95);

    // Area rugs and subtle inset details distinguish collaboration and lounge zones.
    this.add.rectangle(43, 123, 46, 37, 0x527d6c).setStrokeStyle(1, 0xd8be88).setDepth(-92);
    this.add.rectangle(43, 123, 39, 30).setStrokeStyle(1, 0x86a791).setDepth(-91);
    this.add.rectangle(341, 170, 48, 42, 0x6d9c87).setStrokeStyle(1, 0xe2c895).setDepth(-92);
    this.add.rectangle(341, 170, 41, 35).setStrokeStyle(1, 0xabc4a2).setDepth(-91);
    this.add.rectangle(42, 178, 36, 27, 0x8eaa91, 0.6).setStrokeStyle(1, 0xe5ca9d).setDepth(-92);
    this.addText(42, 193, 'COFFEE', { fontSize: '5px', color: '#365e50', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.add.rectangle(250, 169, 40, 27, 0x88aa99, 0.55).setStrokeStyle(1, 0xdcc89c).setDepth(-92);
    this.add.rectangle(298, 82, 156, 74, 0xb9a27a).setStrokeStyle(1, 0xe2c895).setDepth(-92);
    this.add.rectangle(298, 82, 149, 67, 0xd8c49b).setStrokeStyle(1, 0xeee0bf).setDepth(-91);
    for (const x of [245, 295, 345]) {
      this.add.rectangle(x, 83, 28, 15, 0x604536).setStrokeStyle(1, 0x392d27).setDepth(-80);
      this.add.rectangle(x, 81, 25, 10, 0xc58b57).setStrokeStyle(1, 0xe7bd7b).setDepth(-79);
      this.add.rectangle(x - 9, 87, 2, 5, 0x604536).setDepth(-81);
      this.add.rectangle(x + 9, 87, 2, 5, 0x604536).setDepth(-81);
      for (const benchY of [61, 104]) {
        this.add.rectangle(x, benchY, 24, 6, 0x76513a).setStrokeStyle(1, 0x46382e).setDepth(-81);
        this.add.rectangle(x, benchY - 1, 21, 3, 0xd3a56e).setDepth(-80);
      }
      // Tiny shared seasonings, napkins, and a meal tray make the nook feel used, not cluttered.
      this.add.rectangle(x - 8, 79, 5, 4, 0xf0e3c2).setStrokeStyle(1, 0x8e7656).setDepth(-77);
      this.add.rectangle(x - 9, 78, 3, 1, 0xfff3d9).setDepth(-76);
      this.add.rectangle(x - 1, 78, 2, 4, 0xe4d6b7).setStrokeStyle(1, 0x75634a).setDepth(-77);
      this.add.rectangle(x, 76, 2, 1, 0xb24e3d).setDepth(-76);
      this.add.rectangle(x + 3, 78, 2, 4, 0xe4d6b7).setStrokeStyle(1, 0x75634a).setDepth(-77);
      this.add.rectangle(x + 4, 76, 2, 1, 0x333c35).setDepth(-76);
      this.add.ellipse(x + 9, 80, 8, 5, 0xf0e7ce).setStrokeStyle(1, 0x806447).setDepth(-77);
      this.add.rectangle(x + 9, 79, 4, 2, x === 295 ? 0x83a96e : 0xd28a52).setDepth(-76);
    }
    // A small lidded waste bin sits against the nook's east edge, clear of the aisle.
    this.add.rectangle(367, 100, 10, 12, 0x536b5b).setStrokeStyle(1, 0x33483d).setDepth(108);
    this.add.rectangle(367, 94, 12, 3, 0x9a805d).setStrokeStyle(1, 0x574936).setDepth(108);
    this.add.rectangle(367, 94, 5, 1, 0x243b32).setDepth(109);
    this.add.rectangle(367, 103, 5, 1, 0xb7c5a2).setDepth(109);
    this.add.rectangle(367, 107, 8, 2, 0x33483d).setDepth(108);
    this.add.rectangle(298, 43, 68, 16, 0x315e53).setStrokeStyle(1, 0x9ac4a3).setDepth(-80);
    this.addText(298, 43, 'LUNCH NOOK', { fontSize: '6px', color: '#f5e4bd', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.addText(42, 145, 'MEET', { fontSize: '5px', color: '#e5e9cf', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.addText(342, 192, 'RECHARGE', { fontSize: '5px', color: '#ecedcf', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    // Warm pendant strips sit just inside the windowed back wall.
    for (const x of [140, 205, 264, 323]) {
      this.add.rectangle(x, 33, 18, 2, 0xf8e2a4).setDepth(-80);
      this.add.rectangle(x, 35, 12, 1, 0xffe6a3, 0.4).setDepth(-80);
    }
  }

  private drawPropsAndTeam(): void {
    const desks = [{ x: 87, y: 62, id: 'mina', name: 'MINA' }, { x: 87, y: 98, id: 'jules', name: 'JULES' }, { x: 87, y: 157, id: 'ash', name: 'ASH' }];
    this.coworkers = [];
    for (const desk of desks) {
      this.addYSortedProp(desk.x, desk.y, 0);
      const id = desk.id as EmployeeId;
      const character = this.add.sprite(desk.x, desk.y - 23, id, 0);
      character.setDepth(this.feetDepth(character.y, character.displayHeight));
      character.play(`${id}-idle`);
      const label = this.addText(desk.x, desk.y + 15, desk.name, { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#173a32', fontStyle: 'bold' }).setOrigin(0.5).setDepth(desk.y + 20);
      this.coworkers.push({ id, x: desk.x, y: desk.y - 23, sprite: character, label });
    }
    this.addYSortedProp(42, 177, 4);
    this.addYSortedProp(42, 61, 5);
    this.addYSortedProp(351, 118, 5);
    this.addYSortedProp(26, 96, 5, undefined, 0.8);
    this.addYSortedProp(365, 38, 5, undefined, 0.8);
    this.addYSortedProp(43, 122, 7);
    this.addYSortedProp(343, 169, 12);
    this.addYSortedProp(317, 182, 13);
    this.addYSortedProp(348, 142, 6);
    this.add.image(118, 37, 'props', 10).setDepth(-78);
    // RovoLution remains a room feature; the upper-right project terminals live in the portal.
    const terminals = [
      { x: 249, y: 169, app: 'ROVOLUTION', frame: 1, color: '#8055a5' },
    ];
    for (const terminal of terminals) {
      this.addYSortedProp(terminal.x, terminal.y, terminal.frame);
      this.addText(terminal.x, terminal.y + 15, terminal.app, { fontFamily: 'Arial, sans-serif', fontSize: '6px', color: terminal.color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(terminal.y + 18);
    }
    this.addOfficeAmbience();
  }

  private addOfficeAmbience(): void {
    // RovoLution's remaining screen updates subtly; the portal replaces the upper-right terminals.
    const screens: Array<[number, number, number]> = [[249, 169, 0xd9b7e5]];
    screens.forEach(([x, y, color], index) => {
      const line = this.add.rectangle(x - 3, y - 4, 5, 1, color, 0.9).setDepth(y + 13);
      this.tweens.add({ targets: line, scaleX: { from: 0.4, to: 1.5 }, alpha: { from: 0.5, to: 1 }, duration: 1100 + index * 190, delay: index * 170, yoyo: true, repeat: -1 });
      const indicator = this.add.rectangle(x + 7, y + 1, 2, 1, color).setDepth(y + 13);
      this.tweens.add({ targets: indicator, alpha: { from: 0.35, to: 1 }, duration: 1400 + index * 120, yoyo: true, repeat: -1 });
    });
    for (const [index, y] of [62, 98, 157].entries()) {
      const cursor = this.add.rectangle(89, y - 6, 2, 1, 0xf6e3aa).setDepth(y + 13);
      this.tweens.add({ targets: cursor, alpha: { from: 0.25, to: 1 }, duration: 950 + index * 220, yoyo: true, repeat: -1 });
    }
    for (let index = 0; index < 3; index++) {
      const light = this.add.rectangle(352, 139 + index * 4, 2, 1, index === 1 ? 0xf4c66e : 0x98dfaf).setDepth(155);
      this.tweens.add({ targets: light, alpha: { from: 0.25, to: 1 }, duration: 850 + index * 310, delay: index * 180, yoyo: true, repeat: -1 });
    }
    const glow = this.add.ellipse(317, 181, 24, 10, 0xffe6a3, 0.15).setDepth(-90);
    this.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, scaleX: { from: 0.9, to: 1.1 }, duration: 2400, yoyo: true, repeat: -1 });
    for (let index = 0; index < 3; index++) {
      const steam = this.add.ellipse(42 + index, 175, 2, 3, 0xfff2d4, 0).setDepth(190);
      this.tweens.add({ targets: steam, y: 169, x: 40 + index * 2, alpha: { from: 0.65, to: 0 }, duration: 2000, delay: index * 650, repeat: -1 });
    }
  }

  private addOfficeCollisions(): void {
    // Solid desk faces and furniture leave clear walking lanes around each workstation.
    for (const y of [68, 104, 163]) this.addObstacle(87, y, 29, 10);
    // NPC collision bodies sit over the lower half of each character sprite, not their heads.
    for (const y of [62, 98, 157]) this.addObstacle(87, y - 12, 10, 10);
    this.addObstacle(249, 177, 25, 7); // RovoLution terminal stand
    this.addObstacle(43, 129, 24, 7); // collaboration table legs
    this.addObstacle(42, 67, 11, 8); // planter pot
    this.addObstacle(351, 124, 11, 8); // planter pot
    this.addObstacle(26, 101, 9, 6); // small perimeter planter pot
    this.addObstacle(365, 43, 9, 6); // small perimeter planter pot
    this.addObstacle(42, 183, 18, 8); // coffee machine base
    this.addObstacle(343, 178, 26, 6); // lounge sofa feet
    this.addObstacle(317, 191, 10, 4); // lamp base
    this.addObstacle(348, 150, 18, 6); // server rack feet
    this.addObstacle(367, 102, 8, 8); // lunch waste bin base
    this.addObstacle(192, 204, 30, 16); // closed exit door; interact from inside
    for (const x of [245, 295, 345]) {
      this.addObstacle(x, 86, 22, 6); // table legs / lower footprint
      this.addObstacle(x, 61, 18, 2); // north bench contact edge
      this.addObstacle(x, 104, 18, 2); // south bench contact edge
    }
  }

  private addObstacle(x: number, y: number, width: number, height: number): void {
    const obstacle = this.add.rectangle(x, y, width, height, 0x000000, 0).setVisible(false);
    this.obstacles.add(obstacle);
    (obstacle.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
  }

  private addWall(x: number, y: number, width: number, height: number): void {
    const wall = this.add.rectangle(x, y, width, height, 0x24261f, 0).setVisible(false);
    this.walls.add(wall); (wall.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
  }

  private addText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, { ...style, fontFamily: 'Segoe UI, Arial, sans-serif', resolution: 4 });
  }

  private feetDepth(y: number, displayHeight: number): number {
    return y + displayHeight / 2;
  }

  private addYSortedProp(x: number, y: number, frame: number, tint?: number, scale = 1): Phaser.GameObjects.Image {
    const image = this.add.image(x, y, 'props', frame).setScale(scale);
    if (tint !== undefined) image.setTint(tint);
    return image.setDepth(this.feetDepth(y, image.displayHeight));
  }

  private createHud(): void {
    const labelStyle = { color: '#26372e', stroke: '#f0dfb8', strokeThickness: 2, fontStyle: 'bold' };
    this.addText(7, 4, 'STATUS: BLOCKED', { ...labelStyle, fontFamily: 'Arial, sans-serif', fontSize: '9px' }).setDepth(HUD_DEPTH + 1);
    this.dayLabel = this.addText(100, 4, 'DAY 1 / 5', { ...labelStyle, fontFamily: 'Arial, sans-serif', fontSize: '8px' }).setDepth(HUD_DEPTH + 1);
    this.addText(154, 4, 'DELIVERY', { ...labelStyle, fontFamily: 'Arial, sans-serif', fontSize: '6px' }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(210, 9, 44, 5, 0x20342d).setStrokeStyle(1, 0x94a28a).setDepth(HUD_DEPTH + 1);
    this.deliveryBar = this.add.rectangle(210, 9, 2, 3, 0xf07855).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.addText(263, 4, 'MORALE', { ...labelStyle, fontFamily: 'Arial, sans-serif', fontSize: '6px' }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(316, 9, 32, 5, 0x20342d).setStrokeStyle(1, 0x94a28a).setDepth(HUD_DEPTH + 1);
    this.moraleBar = this.add.rectangle(316, 9, 25, 3, 0xf5bd43).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.clockLabel = this.addText(376, 4, '9:00', { ...labelStyle, fontFamily: 'Arial, sans-serif', fontSize: '8px' }).setOrigin(1, 0).setDepth(HUD_DEPTH + 1);
  }

  private createWayfinding(): void {
    this.objectiveMarker = this.add.image(0, 0, 'ui-icons', 4).setDepth(HUD_DEPTH - 1);
    this.tweens.add({ targets: this.objectiveMarker, alpha: { from: 1, to: 0.65 }, duration: 700, yoyo: true, repeat: -1 });
    this.add.rectangle(192, 27, 220, 11, 0x263e34, 0.95).setDepth(HUD_DEPTH - 2);
    this.objectiveLabel = this.addText(192, 27, '', { fontSize: '6.5px', color: '#fff4d6', fontStyle: 'bold' }).setOrigin(0.5).setDepth(HUD_DEPTH - 1);
    this.updateWayfinding();
  }

  private updateWayfinding(): void {
    const suggestion = nextStep(campaign);
    const positions: Partial<Record<GuidanceTarget, [number, number]>> = {
      mina: [105, 54], jules: [105, 91], ash: [105, 150], rovo: [268, 166],
    };
    const guidedTarget: GuidanceTarget | undefined = this.tutorialStep === 1 ? 'mina' : this.tutorialStep === 2 ? 'wiki' : this.tutorialStep === 3 ? 'board' : this.tutorialStep === 4 ? 'jules' : this.tutorialStep === 5 ? 'rovo' : undefined;
    const target = campaign.minutesRemaining <= 0 ? 'pause' : guidedTarget ?? suggestion.target;
    const guidedObjectives: Partial<Record<GuidanceTarget, string>> = { mina: 'Speak to Mina', wiki: 'Find the current guide', board: 'Inspect the workflow', jules: 'Assign the form to Jules', rovo: 'Verify RovoLution’s source' };
    const destination = positions[target];
    this.objectiveMarker?.setVisible(!!destination);
    if (destination) this.objectiveMarker?.setPosition(...destination);
    const objective = campaign.minutesRemaining <= 0 ? suggestion.objective : guidedTarget ? guidedObjectives[guidedTarget] ?? suggestion.objective : suggestion.objective;
    const portalOnly = target === 'board' || target === 'wiki' || target === 'desk' || target === 'automation';
    this.objectiveLabel?.setText(`NEXT  ·  ${objective.toUpperCase()}${portalOnly ? '  [P PORTAL]' : target === 'pause' ? '  [ESC]' : ''}`);
  }

  private createStations(): void {
    this.stations = [
      { x: 87, y: 62, label: 'Mina — Backend', action: () => this.openEmployee('mina') },
      { x: 87, y: 98, label: 'Jules — Frontend', action: () => this.openEmployee('jules') },
      { x: 87, y: 157, label: 'Ash — QA / DevOps', action: () => this.openEmployee('ash') },
      { x: 249, y: 169, label: 'RovoLution assistant', action: () => this.openRovo() },
      { x: 192, y: 190, label: 'Office exit — file day report', action: () => this.openExitConfirmation() },
      { x: 66, y: 136, label: 'Meet area', action: () => this.animateAreaVisit('MEET', 'CHAT', '#bfdbfe') },
      { x: 60, y: 181, label: 'Coffee area', action: () => this.animateAreaVisit('COFFEE', 'SIP!', '#f5bd43') },
      { x: 327, y: 194, label: 'Recharge area', action: () => this.animateAreaVisit('RECHARGE', 'AHH…', '#9dd6f5') },
    ];
    for (const station of this.stations) {
      const outline = this.add.rectangle(station.x, station.y, 34, 28).setStrokeStyle(1, 0xf6d071).setVisible(false).setDepth(HUD_DEPTH - 3);
      const zone = this.add.zone(station.x, station.y, 30, 28).setInteractive({ useHandCursor: true }).setDepth(8);
      zone.on('pointerover', () => { if (!this.modalOpen) outline.setVisible(true); });
      zone.on('pointerout', () => outline.setVisible(false));
      zone.on('pointerdown', () => {
        outline.setVisible(false);
        if (!this.modalOpen) { audioManager.playSfx('terminal'); station.action(); }
      });
    }
  }

  private openTutorialIntro(): void {
    this.showTutorialDialogue([
      { title: 'Welcome to Atlazian', text: 'I’m Brovo. We have five working days to launch a laptop-request portal that employees can actually use.' },
      { title: 'Your job as project lead', text: 'Clarify the request, unblock the tools, assign the team and make time for testing. You don’t write the code yourself.' },
      { title: 'The Jirrational board', text: 'The project board is our map of work. Open Jirrational from the work portal (P) to see each ticket, status, owner and blocker.' },
      { title: 'One portal, all the systems', text: 'P opens Jirrational, ConFlooence, HELP.ME Desk, AutoMAYhem and RovoLution in one place. The former terminal corner is now the team lunch nook.' },
      { title: 'Read a ticket', text: 'Open a card in Jirrational to see what is blocked and where to go next. Its Workflow tab shows permissions and fields.' },
      { title: 'Explore the office', text: 'Move with WASD or arrows. Press E or Space near a desk, Meet/Coffee/Recharge area or the exit, or click it. Use the portal for project systems; talk to teammates for human work.' },
      { title: 'Get work moving', text: 'Assign an unblocked task, then start it. Developers progress each hour as you make changes or advance time from the pause menu.' },
      { title: 'Time and help', text: 'Changes take 15 minutes; inspection is free. The team takes lunch from 1:00 to 1:30 each day. Open Q for your quest log; Esc or the central exit can file the day report.' },
      { title: 'First: meet Mina', text: 'Find Mina at the upper-left desk and ask for help. Press T any time to hear my current guidance again.' },
    ], () => { this.tutorialStep = 1; this.lastTutorialStep = 1; });
  }

  private openTutorialNudge(title: string, body: string, nextStep: number): void {
    this.tutorialStep = nextStep;
    this.clearPanel();
    this.lastTutorialStep = nextStep;
    this.showTutorialDialogue([{ title, text: body }]);
  }

  private showTutorialStep(replay = false): void {
    const steps: Record<number, TutorialPage> = {
      1: { title: 'First: meet Mina', text: 'Find Mina at the upper-left desk. Walk up and press E, or click her desk.' },
      2: { title: 'Follow the blocker', text: 'Mina needs clear requirements. Open ConFlooence in the work portal (P) and find the current employee equipment guide.' },
      3: { title: 'A workflow with opinions', text: 'Open Jirrational from the work portal (P). Inspect the shared workflow, fix the permission and remove the unused field.' },
      4: { title: 'Give Jules the form', text: 'Speak to Jules and assign the form once its dependencies are ready. Each assignment takes 15 minutes.' },
      5: { title: 'Trust, but verify', text: 'Open RovoLution from the work portal (P). Check its cited guide before trusting any confident claims.' },
      6: { title: 'You have the basics', text: 'Use P for the project systems and Q for your quest log. Talk to colleagues for assigning, starting and reviewing their work.' },
    };
    const step = Math.max(1, Math.min(6, this.tutorialStep));
    if (!replay && (this.tutorialStep < 1 || step <= this.lastTutorialStep || step === 6)) return;
    this.lastTutorialStep = Math.max(this.lastTutorialStep, step);
    const pages = [steps[step]];
    if (step === 3) pages.push({ title: 'Keep an eye on the clock', text: 'When the workday ends, press Esc and file the report. Your progress carries over to tomorrow.' });
    this.showTutorialDialogue(pages);
  }

  private showTutorialDialogue(pages: TutorialPage[], onDone: () => void = () => {}): void {
    this.clearPanel();
    this.questLog?.setVisible(false);
    this.tutorialDialogue?.destroy();
    if (this.tutorialKeyHandler) window.removeEventListener('keydown', this.tutorialKeyHandler, true);
    this.modalOpen = true;
    this.player.setVelocity(0);
    const finish = (skip: boolean) => {
      this.tutorialDialogue = undefined;
      if (this.tutorialKeyHandler) window.removeEventListener('keydown', this.tutorialKeyHandler, true);
      this.tutorialKeyHandler = undefined;
      if (skip) { this.tutorialStep = 6; this.lastTutorialStep = 6; } else onDone();
      this.modalOpen = false;
      this.questLog?.setVisible(true);
      SaveSystem.save(campaign);
      SaveSystem.saveTutorial(this.tutorialStep, this.lastTutorialStep);
    };
    this.tutorialDialogue = new TutorialDialogue(this, pages, () => finish(false), () => finish(true));
    // Handle conversation keys before Phaser's gameplay bindings, without advancing the office beneath the dialogue.
    this.tutorialKeyHandler = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.quest-log')) return;
      if (event.repeat) return;
      if (event.key === 'Enter' || event.code === 'Space' || event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === 'Escape') this.tutorialDialogue?.skip();
        else this.tutorialDialogue?.advance();
      }
    };
    window.addEventListener('keydown', this.tutorialKeyHandler, true);
  }

  private refreshHud(): void {
    if (this.deliveryBar) this.deliveryBar.width = Math.max(2, 44 * campaign.delivery / 100);
    if (this.moraleBar) this.moraleBar.width = Math.max(2, 32 * campaign.morale / 100);
    this.dayLabel?.setText(`DAY ${campaign.day} / 5`);
    this.clockLabel?.setText(campaign.clockLabel);
  }

  private moveCoworker(coworker: Coworker, x: number, y: number, duration: number): Promise<void> {
    return new Promise((resolve) => this.tweens.add({
      targets: coworker.sprite,
      x,
      y,
      duration,
      ease: 'Sine.easeInOut',
      onUpdate: () => coworker.sprite.setDepth(this.feetDepth(coworker.sprite.y, coworker.sprite.displayHeight)),
      onComplete: () => resolve(),
    }));
  }

  private fadeObject(target: { alpha: number }, alpha: number, duration: number): Promise<void> {
    return new Promise((resolve) => this.tweens.add({ targets: target, alpha, duration, ease: 'Sine.easeInOut', onComplete: () => resolve() }));
  }

  private wait(milliseconds: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(milliseconds, () => resolve()));
  }

  private async sendCoworkersHome(): Promise<void> {
    const exitOrder: EmployeeId[] = ['ash', 'jules', 'mina'];
    await Promise.all(exitOrder.map(async (id, index) => {
      const coworker = this.coworkers.find((person) => person.id === id);
      if (!coworker) return;
      const { sprite, label, y } = coworker;
      coworker.activityTween?.stop();
      coworker.activityTween = undefined;
      await this.wait(index * 280);
      sprite.play(`${id}-walk`, true);
      label.setAlpha(0);
      await this.moveCoworker(coworker, 160, y, 520);
      await this.moveCoworker(coworker, 160, 184, Math.max(450, Math.abs(184 - y) * 7));
      await this.moveCoworker(coworker, 192, 202, 500);
      await this.moveCoworker(coworker, 192, 228, 650);
      await this.fadeObject(sprite, 0, 260);
      sprite.anims.stop();
      sprite.setFrame(0);
    }));
  }

  private async bringCoworkersIn(): Promise<void> {
    const arrivalOrder: EmployeeId[] = ['ash', 'jules', 'mina'];
    await Promise.all(arrivalOrder.map(async (id, index) => {
      const coworker = this.coworkers.find((person) => person.id === id);
      if (!coworker) return;
      const { sprite, label, x, y } = coworker;
      sprite.setPosition(192, 228 + index * 14).setAlpha(1).setFlipX(false).play(`${coworker.id}-walk`, true);
      label.setAlpha(0);
      await this.wait(index * 280);
      await this.moveCoworker(coworker, 192, 202, 500);
      await this.moveCoworker(coworker, 192, 184, 450);
      await this.moveCoworker(coworker, 160, 184, 500);
      await this.moveCoworker(coworker, 160, y, Math.max(450, Math.abs(184 - y) * 7));
      sprite.setFlipX(true);
      await this.moveCoworker(coworker, x, y, 520);
      sprite.setFlipX(false).play(`${coworker.id}-idle`);
      label.setAlpha(1);
    }));
  }

  private async transitionIntoOffice(title?: string): Promise<void> {
    this.transitionActive = true;
    this.clearPanel();
    this.modalOpen = true;
    this.player?.setVelocity(0);
    this.questLog?.setVisible(false);
    const cover = this.add.rectangle(192, 108, 384, 216, 0x07121e, 1).setAlpha(0).setDepth(MODAL_DEPTH + 10);
    const titleText = title ? this.addText(192, 108, title, { fontFamily: 'Arial, sans-serif', fontSize: '22px', color: '#ffffff', fontStyle: 'bold', letterSpacing: 2 }).setOrigin(0.5).setAlpha(0).setDepth(MODAL_DEPTH + 11) : undefined;
    await this.fadeObject(cover, 1, 420);
    if (titleText) {
      titleText.setAlpha(1);
      await this.wait(720);
    } else {
      await this.wait(180);
    }
    await Promise.all([
      this.bringCoworkersIn(),
      this.fadeObject(cover, 0, 950),
      titleText ? this.wait(430).then(() => this.fadeObject(titleText, 0, 300)) : Promise.resolve(),
    ]);
    cover.destroy();
    titleText?.destroy();
    this.modalOpen = false;
    this.questLog?.setVisible(true);
    this.transitionActive = false;
  }

  private openPanel(title: string, body: string, choices: Choice[], eyebrow = 'ATLazian / INTERNAL SYSTEM'): void {
    this.input.setDefaultCursor('default');
    const outcome = title.toUpperCase();
    const failed = /BLOCKED|NOT READY|NOT APPLIED|UNAVAILABLE|NOT CHANGED|NOT VERIFIED|UNSAFE|FAILED|REJECTED/.test(outcome);
    const completed = /ACCEPTED|VERIFIED|LINKED|GRANTED|ENABLED|MAPPED|STARTED|ASSIGNED|CREATED|RECORDED/.test(outcome);
    const report = /END-OF-DAY EVALUATION|MORNING TRIAGE/.test(outcome);
    audioManager.playSfx(report ? 'dayReport' : failed ? 'blocked' : completed ? 'confirm' : 'panelOpen');
    this.clearPanel(); this.modalOpen = true; this.player.setVelocity(0);
    this.questLog?.setVisible(false);
    const veil = this.add.rectangle(192, 108, 384, 216, UI_COLORS.backdrop, 0.78).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH);
    const bg = this.add.rectangle(192, 108, 362, 176, UI_COLORS.surface, 1).setStrokeStyle(1, UI_COLORS.border).setDepth(MODAL_DEPTH + 1);
    veil.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const bounds = bg.getBounds();
      if (pointer.worldX < bounds.left || pointer.worldX > bounds.right || pointer.worldY < bounds.top || pointer.worldY > bounds.bottom) this.closePanel();
    });
    const head = this.add.rectangle(192, 39, 360, 36, UI_COLORS.navy).setDepth(MODAL_DEPTH + 2);
    const tag = this.addText(22, 23, eyebrow.toUpperCase(), { fontSize: '8px', color: '#bfdbfe', letterSpacing: 1 }).setDepth(MODAL_DEPTH + 3);
    const titleText = this.addText(22, 37, title, { fontSize: '13px', color: '#ffffff', fontStyle: 'bold' }).setDepth(MODAL_DEPTH + 3);
    const bodyText = this.addText(22, 62, body, { fontSize: '7px', color: '#172b4d', lineSpacing: 0, maxLines: 8, fixedWidth: 330, fixedHeight: 62, wordWrap: { width: 330 } }).setDepth(MODAL_DEPTH + 3);
    const maxRows = 5;
    const buttonTop = 128;
    const safeSpacing = 14;
    let selected = 0;
    const buttons: Phaser.GameObjects.Rectangle[] = [];
    choices.slice(0, maxRows).forEach((choice, index) => {
      const y = buttonTop + index * safeSpacing;
      const color = choice.tone === 'good' ? UI_COLORS.blue : choice.tone === 'bad' ? UI_COLORS.danger : UI_COLORS.neutral;
      const labelColor = choice.tone === 'good' || choice.tone === 'bad' ? '#ffffff' : '#172b4d';
      const rect = this.add.rectangle(192, y, 324, 12, color).setStrokeStyle(1, UI_COLORS.borderStrong).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 2);
      const visibleLabel = choice.label.length > 88 ? `${choice.label.slice(0, 85).trimEnd()}…` : choice.label;
      const label = this.addText(36, y - 5, `${index + 1}. ${visibleLabel}`, { fontFamily: 'Arial, sans-serif', fontSize: choice.label.length > 58 ? '7px' : '8px', color: labelColor, fontStyle: 'bold', fixedWidth: 306 }).setDepth(MODAL_DEPTH + 3);
      buttons.push(rect);
      rect.on('pointerover', () => { selected = index; buttons.forEach((button, i) => button.setStrokeStyle(i === selected ? 2 : 1, i === selected ? UI_COLORS.blue : UI_COLORS.borderStrong)); rect.setFillStyle(choice.tone === 'good' ? UI_COLORS.blueHover : choice.tone === 'bad' ? 0xc9372c : UI_COLORS.neutralHover); });
      rect.on('pointerout', () => rect.setFillStyle(color));
      rect.on('pointerdown', () => { audioManager.playSfx('uiClick'); choice.action(); }); label.setInteractive({ useHandCursor: true }).on('pointerdown', () => { audioManager.playSfx('uiClick'); choice.action(); });
      this.panelItems.push(rect, label);
    });
    const close = this.addText(351, 23, '×', { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#bfdbfe', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 3);
    close.on('pointerdown', () => this.closePanel());
    this.panelItems.push(veil, bg, head, tag, titleText, bodyText, close);
    if (buttons[0]) buttons[0].setStrokeStyle(2, UI_COLORS.blue);
    this.panelKeyHandler = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.quest-log')) return;
      if (event.repeat) return;
      const shown = choices.slice(0, maxRows);
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.closePanel(); return; }
      if (!shown.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); event.stopImmediatePropagation();
        selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        buttons.forEach((button, i) => button.setStrokeStyle(i === selected ? 2 : 1, i === selected ? UI_COLORS.blue : UI_COLORS.borderStrong));
      } else if (event.key === 'Enter' || event.code === 'Space' || /^[1-5]$/.test(event.key)) {
        const index = /^[1-5]$/.test(event.key) ? Number(event.key) - 1 : selected;
        if (shown[index]) { event.preventDefault(); event.stopImmediatePropagation(); shown[index].action(); }
      }
    };
    window.addEventListener('keydown', this.panelKeyHandler, true);
    SaveSystem.save(campaign);
    SaveSystem.saveTutorial(this.tutorialStep, this.lastTutorialStep);
  }

  private clearPanel(): void {
    if (this.panelKeyHandler) window.removeEventListener('keydown', this.panelKeyHandler, true);
    this.panelKeyHandler = undefined;
    this.panelItems.forEach((item) => item.destroy()); this.panelItems = [];
  }
  private closePanel(): void {
    audioManager.playSfx('panelClose');
    this.clearPanel(); this.modalOpen = false;
    this.questLog?.setVisible(true);
    this.showTutorialStep();
  }

  private showWorkerDialogue(id: EmployeeId, line: string, choices: Choice[]): void {
    this.clearPanel();
    this.questLog?.setVisible(false);
    this.workerDialogue?.destroy();
    if (this.workerKeyHandler) window.removeEventListener('keydown', this.workerKeyHandler, true);
    this.modalOpen = true;
    this.player.setVelocity(0);
    const roles: Record<EmployeeId, string> = { mina: 'Backend', jules: 'Frontend', ash: 'QA / DevOps' };
    const release = () => {
      if (this.workerKeyHandler) window.removeEventListener('keydown', this.workerKeyHandler, true);
      this.workerKeyHandler = undefined;
      this.workerDialogue = undefined;
    };
    this.workerDialogue = new WorkerDialogue(this, id, roles[id], `${id}-portrait`, line, choices,
      (choice) => { release(); choice.action(); },
      () => { release(); this.closePanel(); },
    );
    this.workerKeyHandler = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.quest-log')) return;
      if (event.repeat) return;
      if (this.workerDialogue?.handleKey(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', this.workerKeyHandler, true);
    SaveSystem.save(campaign);
    SaveSystem.saveTutorial(this.tutorialStep, this.lastTutorialStep);
  }

  private openEmployee(id: EmployeeId): void {
    const names = { mina: 'Mina', jules: 'Jules', ash: 'Ash' };
    if (id === 'mina' && this.tutorialStep === 1) this.tutorialStep = 2;
    const developer = campaign.inspectDeveloper(id);
    const assigned = developer?.assigned.find((workId) => {
      const work = campaign.inspectWorkItem(workId);
      return work && work.assignee === id && work.status !== 'Done' && work.status !== 'Cancelled';
    });
    const taskId = assigned ?? (id === 'mina' ? 'LP-3' : id === 'jules' ? 'LP-2' : 'LP-4');
    const task = campaign.inspectWorkItem(taskId)!;
    const skills = Object.entries(developer?.skills ?? {}).map(([skill, level]) => `${skill} ${level}`).join(' · ');
    const blockers = task.blockers.map((entry) => `• ${entry.message}`).join('\n') || 'No current blocker is recorded.';
    const spoken: Record<EmployeeId, string> = {
      mina: task.blockers.length ? 'I can handle the integration, but I need clear requirements and a reliable routing guide.' : 'The routing work looks actionable. Shall we review the next step?',
      jules: task.blockers.length ? 'I can build the form. First, we need requirements and a transition I can actually use.' : 'The form is ready for focused work. What would you like to do?',
      ash: task.blockers.length ? 'I can check the approval flow, but this process has a blocker we should inspect.' : 'The approval work is in a better place. Let’s check what remains.',
    };
    const choices: Choice[] = [];
    if (task.assignee !== id && task.status !== 'Done') choices.push({
      label: `Assign ${task.id} (${task.estimate}h estimate · 15 min)`, tone: 'good', action: () => {
        const result = campaign.assignTask(taskId, id);
        if (!result.ok) {
          const actions: Choice[] = [{ label: 'Review blockers', action: () => this.openEmployee(id) }];
          if (id === 'mina' && this.tutorialStep === 2) actions.unshift({ label: 'Open ConFlooence / current requirements', tone: 'good', action: () => this.openWiki() });
          this.openPanel('ASSIGNMENT NOT READY', result.reason ?? 'The task cannot be assigned yet.', actions);
          return;
        }
        if (id === 'jules' && this.tutorialStep === 4) this.openTutorialNudge('Good delegation', 'Jules owns the form task. Ask RovoLution for a summary, then verify its source before trusting the answer.', 5);
        else this.openPanel('WORK ASSIGNED', `${task.id} is now owned by ${names[id]}. The remaining work estimate and blockers stay on the shared ticket.`, [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
      },
    });
    if (task.assignee === id && task.status === 'Ready') choices.push({ label: `Start ${task.id} via workflow`, tone: 'good', action: () => {
      const result = campaign.transitionWorkItem(task.id, 'In Progress', { id, roles: new Set(['developer']) });
      this.openPanel(result.ok ? 'WORK STARTED' : 'TRANSITION BLOCKED', result.ok ? `${task.id} is In Progress. ${names[id]} contributes as work hours pass.` : result.reason ?? 'Transition rejected.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (task.assignee === id && task.remaining === 0 && task.status === 'Review' && task.type !== 'QA') choices.push({ label: 'Review acceptance criteria (free)', action: () => {
      const missing = task.acceptanceCriteria.filter((criterion) => !task.satisfiedCriteria.includes(criterion));
      const reviewChoices: Choice[] = missing.map((criterion) => ({ label: `Accept: ${criterion}`, tone: 'good', action: () => {
        const result = campaign.completeWorkCriterion(task.id, criterion);
        this.openPanel(result.ok ? 'CRITERION RECORDED' : 'REVIEW BLOCKED', result.ok ? `Accepted “${criterion}”. Remaining criteria: ${task.acceptanceCriteria.filter((entry) => !task.satisfiedCriteria.includes(entry)).length - 1}.` : result.reason ?? 'No change.', [{ label: 'Continue review', action: () => this.openEmployee(id) }]);
      } }));
      if (missing.length === 0) reviewChoices.push({ label: 'Accept and transition to Done (QA reviewer)', tone: 'good', action: () => {
        const result = campaign.transitionWorkItem(task.id, 'Done', { id: 'ash', roles: new Set(['qa']) }, { component: task.type, riskClass: task.qualityRisk ? 'standard' : 'none' });
        this.openPanel(result.ok ? 'WORK ITEM ACCEPTED' : 'REVIEW GATE BLOCKED', result.ok ? `${task.id} is Done; acceptance criteria were completed before the valid review transition.` : result.reason ?? 'Review rejected.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }]);
      } });
      reviewChoices.push({ label: 'Back to check-in', action: () => this.openEmployee(id) });
      this.openPanel(`${task.id} / ACCEPTANCE REVIEW`, missing.length ? `Implementation is complete. These acceptance criteria still need evidence:\n${missing.map((criterion) => `• ${criterion}`).join('\n')}` : 'All criteria have evidence. A QA-role reviewer can now move this item from Review to Done.', reviewChoices);
    } });
    if (task.assignee === id && task.type === 'QA' && task.status === 'Review' && task.remaining === 0) choices.push({ label: 'Run normal and rejected-path checks (QA)', tone: 'good', action: () => {
      const result = campaign.completeQa(task.id, true);
      if (result.ok) campaign.transitionWorkItem(task.id, 'Done', { id, roles: new Set(['qa']) }, { component: 'Portal', riskClass: 'standard', testPlan: 'normal and rejected paths passed' });
      this.openPanel(result.ok ? 'QA ACCEPTED' : 'QA NOT READY', result.ok ? `${task.id} passed both paths and entered Done with a linked test result.` : result.reason ?? 'No change.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }]);
    } });
    choices.unshift({ label: 'Ask for help with this task', action: () => {
      if (id === 'mina') campaign.completedMilestones.add('asked-mina-for-help');
      this.showWorkerDialogue(id, getWorkerAdvice(campaign, id, task), [
        { label: 'Back to conversation', action: () => this.openEmployee(id) },
        { label: 'Close conversation', action: () => this.closePanel() },
      ]);
    } });
    choices.push({ label: 'Inspect task and team stats', action: () => this.openPanel(`${names[id]} / WORK ITEM INSPECTION`, `${task.id}: ${task.title} · ${task.remaining.toFixed(1)} / ${task.estimate} estimated hours · ${task.status}\n${blockers}\nDependencies: ${task.dependencies.join(', ') || 'none'} · Sources: ${task.linkedDocuments.join(', ') || 'none'}\nFOCUS ${developer?.focus ?? 0} · STRESS ${developer?.stress ?? 0} · CAPACITY ${developer?.capacity ?? 0}\n${skills.toUpperCase()}`, [{ label: 'Back to conversation', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]) });
    choices.push({ label: 'Browse other actionable work', action: () => {
      const candidates = [...campaign.workItems.values()].filter((item) => item.status !== 'Done' && item.status !== 'Cancelled');
      const workChoices: Choice[] = candidates.slice(0, 4).map((item) => ({
        label: `${item.id} ${item.title} · ${item.remaining.toFixed(1)}h remaining`,
        action: () => {
          const result = campaign.assignTask(item.id, id);
          this.openPanel(result.ok ? 'WORK ASSIGNED' : 'CANNOT ASSIGN YET', result.ok ? `${item.id} assigned to ${names[id]}. Continue to start it through Jirrational when dependencies, permission and blockers allow.` : result.reason ?? 'No change.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
        },
      }));
      workChoices.push({ label: 'Back to check-in', action: () => this.openEmployee(id) });
      this.openPanel(`${names[id]} / AVAILABLE WORK`, 'Assignment requires capacity, matching skills, project access and satisfied hard dependencies. Blockers remain visible after assignment.', workChoices);
    } });
    choices.push({ label: 'Close check-in', action: () => this.closePanel() });
    this.showWorkerDialogue(id, spoken[id], choices);
  }

  private openWorkflow(): void {
    this.clearPanel();
    this.portalHub?.openJiraWorkflow();
  }

  private openWiki(): void {
    const docs = campaign.searchDocuments('laptop employee hardware', 'lead');
    const current = campaign.documents.get('DOC-CURRENT')!;
    const lp3 = campaign.inspectWorkItem('LP-3')!;
    const routingReader = lp3.assignee && lp3.assignee !== 'lead' ? lp3.assignee : 'mina';
    const choices: Choice[] = [
      { label: `${current.title} — ${current.owner} — current, linked to LP-3`, tone: 'good', action: () => this.openCurrentDocument() },
      { label: 'Laptop Provisioning — 2022 — superseded', tone: 'bad', action: () => this.openPanel('STALE SOURCE / PROVENANCE', 'Owned by a former IT owner and routes to a retired queue. Search ranking is not proof of freshness.', [{ label: 'Back to search', action: () => this.openWiki() }]) },
      { label: 'Hardware Requests — Contractors — different audience', action: () => this.openPanel('WRONG AUDIENCE', 'This page is current, but it describes contractor onboarding rather than employee laptop requests.', [{ label: 'Back to search', action: () => this.openWiki() }]) },
    ];
    if (!current.readableBy.has(routingReader)) choices.push({ label: `Grant ${routingReader} current-page access (15 min)`, tone: 'good', action: () => {
      const result = campaign.grantDocumentAccess('DOC-CURRENT', routingReader);
      this.openPanel(result.ok ? 'ACCESS GRANTED' : 'ACCESS NOT CHANGED', result.ok ? `${routingReader} can now read the authoritative employee routing map.` : result.reason ?? 'No change.', [{ label: 'Back to document', action: () => this.openCurrentDocument() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Close search', action: () => this.closePanel() });
    this.openPanel('CONFLOOENCE / DOCUMENT ARCHAEOLOGY', `${docs.length} plausible pages. Compare ownership, audience, freshness and linked tickets.\nLP-3 blocker: ${lp3.blockers.find((entry) => entry.code === 'documentation')?.message ?? 'source linked'}`, choices, 'CONFLOOENCE / PROVENANCE');
  }

  private openCurrentDocument(): void {
    const lp1 = campaign.inspectWorkItem('LP-1')!;
    const lp3 = campaign.inspectWorkItem('LP-3')!;
    const acceptedFields = lp1.satisfiedCriteria.includes('business justification');
    const choices: Choice[] = [];
    if (!lp1.linkedDocuments.includes('DOC-CURRENT')) choices.push({ label: 'Link source to LP-1 (15 min)', tone: 'good', action: () => {
      const result = campaign.linkAuthoritativeDocument('DOC-CURRENT', 'LP-1', 'lead');
      this.openPanel(result.ok ? 'SOURCE LINKED' : 'LINK BLOCKED', result.ok ? 'LP-1 now has current provenance. Confirm the required request fields as a separate task action.' : result.reason ?? 'No change.', [{ label: 'Confirm request fields (15 min)', tone: 'good', action: () => this.confirmRequirements() }, { label: 'Back to source', action: () => this.openCurrentDocument() }]);
    } });
    if (lp1.linkedDocuments.includes('DOC-CURRENT') && !acceptedFields) choices.push({ label: 'Confirm employee, department, laptop type and justification (15 min)', tone: 'good', action: () => this.confirmRequirements() });
    if (!lp3.linkedDocuments.includes('DOC-CURRENT')) choices.push({ label: `Link routing map to LP-3 (15 min)`, tone: 'good', action: () => {
      const result = campaign.linkAuthoritativeDocument('DOC-CURRENT', 'LP-3', 'lead');
      this.openPanel(result.ok ? 'ROUTING SOURCE LINKED' : 'LINK / ACCESS BLOCKED', result.ok ? 'LP-3 now cites the employee category-to-queue routing map.' : result.reason ?? 'No change.', [{ label: 'Review access or task owner', action: () => this.openWiki() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (!campaign.documents.get('DOC-OLD')?.superseded) choices.push({ label: 'Mark 2022 copy superseded (15 min)', action: () => {
      const result = campaign.markDocumentSuperseded('DOC-OLD');
      this.openPanel(result.ok ? 'DUPLICATE RETIRED' : 'CHANGE NOT APPLIED', result.ok ? 'The old page remains in history, but search now identifies it as superseded.' : result.reason ?? 'No change.', [{ label: 'Back to current source', action: () => this.openCurrentDocument() }]);
    } });
    choices.push({ label: 'Back to search', action: () => this.openWiki() });
    this.openPanel('EMPLOYEE EQUIPMENT REQUESTS', 'Owner: IT Operations · Updated: today · Audience: employees · Linked ticket: LP-3.\nClaims: employee equipment queue, category-to-queue routing map, request fields. The lead can read it; the assignee may still need access.', choices, 'CONFLOOENCE / CURRENT SOURCE');
  }

  private confirmRequirements(): void {
    const result = campaign.resolveRequirements(['employee', 'department', 'laptop type', 'business justification']);
    if (result.ok && this.tutorialStep === 2) this.tutorialStep = 3;
    this.openPanel(result.ok ? 'REQUIREMENTS ACCEPTED' : 'REQUIREMENTS STILL BLOCKED', result.ok ? 'LP-1 confirms employee, department, laptop type and business justification with the current guide linked. Next fix Jirrational permission and remove the unused field.' : result.reason ?? 'No change.', [{ label: 'Open Jirrational workflow', tone: 'good', action: () => this.openWorkflow() }, { label: 'Return to office', action: () => this.closePanel() }]);
  }

  private openHelpDesk(): void {
    const requests = [...campaign.requests.values()];
    const parent = requests.find((request) => !request.parentId);
    const open = requests.filter((request) => request.status === 'Open');
    const choices: Choice[] = [];
    if (parent && !campaign.requestsTriaged) choices.push({ label: `Link duplicates under ${parent.id}; preserve requesters; send update (15 min)`, tone: 'good', action: () => {
      const result = campaign.triageDuplicateRequests(parent.id);
      this.openPanel(result.ok ? 'PARENT INCIDENT CREATED' : 'TRIAGE NOT APPLIED', result.ok ? `${parent.id} is the parent. ${[...campaign.requests.values()].filter((request) => request.parentId === parent.id).map((request) => request.id).join(', ')} remain traceable and each requester received a customer-facing update. Internal notes stay private.` : result.reason ?? 'No change.', [{ label: 'Review queue', action: () => this.openHelpDesk() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (open.length) choices.push({ label: `Close ${open[0].id} without resolving (dashboard shortcut)`, tone: 'bad', action: () => {
      campaign.closeRequestWithoutResolution(open[0].id);
      this.openPanel('REQUESTER STILL WAITING', `${open[0].id} is closed, but the outage remains unresolved. Quality and morale fell; the request history stays visible.`, [{ label: 'Inspect service history', action: () => this.openHelpDesk() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Inspect response and resolution timers (free)', action: () => this.openPanel('SLA / TWO DIFFERENT CLOCKS', requests.map((request) => `${request.id} · ${request.status} · response ${request.responded ? 'met' : request.responseBreached ? 'BREACHED' : `${request.responseTicksRemaining} tick(s)`} · resolution ${request.resolutionBreached ? 'BREACHED' : `${request.resolutionTicksRemaining} tick(s)`} · parent ${request.parentId ?? 'none'}`).join('\n'), [{ label: 'Back to queue', action: () => this.openHelpDesk() }]) });
    choices.push({ label: 'Close queue', action: () => this.closePanel() });
    this.openPanel('HELP.ME DESK / QUEUE', `${requests.length} employee requests · ${open.length} open · response is not resolution.\nOne outage has duplicate reports; link them to a parent incident and keep each requester traceable.`, choices, 'HELP.ME DESK / REQUESTS');
  }

  private openAutomation(): void {
    const audit = campaign.automationAudit.slice(-4);
    const choices: Choice[] = [
      { label: `${campaign.automationGuard ? '✓' : '□'} Toggle guard: status is not already Awaiting Approval (15 min)`, tone: 'good', action: () => { campaign.configureAutomationGuard(!campaign.automationGuard); this.openAutomation(); } },
      { label: 'Dry-run on 3 requests (free; no live changes)', action: () => {
        const test = campaign.testConfirmationAutomation(['HD-421', 'HD-422', 'HD-423']);
        this.openPanel(test.safe ? 'DRY RUN / SAFE SAMPLE' : 'DRY RUN / LOOP PREVENTED', `${test.checked} checked · ${test.actions} action(s) · ${test.noAction} no action · ${test.loops} loop(s).\n${test.detail}\n\nLive request state was not changed.`, [{ label: 'Back to rule', action: () => this.openAutomation() }], 'AUTOMAYHEM / AUDIT LOG');
      } },
    ];
    if (!campaign.automationEnabled) choices.push({ label: `${campaign.automationGuard ? 'Enable tested rule' : 'Enable anyway (risky)'} (15 min)`, tone: campaign.automationGuard ? 'good' : 'bad', action: () => {

      const result = campaign.enableConfirmationAutomation();
      this.openPanel(result.ok ? campaign.automationSafe ? 'SAFE RULE ENABLED' : 'UNSAFE RULE ENABLED / LOOP MONITORING ON' : 'ENABLE BLOCKED', result.ok ? campaign.automationSafe ? 'The tested guard makes the retrigger a no-action. The daily budget and audit log remain active.' : 'The failed dry-run predicted a loop. Live repetition will be stopped and logged, but budget and process debt are at risk.' : result.reason ?? 'No change.', [{ label: 'Back to builder', action: () => this.openAutomation() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Inspect recent audit entries (free)', action: () => this.openPanel('AUTOMATION AUDIT', audit.length ? audit.map((entry) => `tick ${entry.tick} · ${entry.itemId} · ${entry.result}: ${entry.detail}`).join('\n') : 'No executions yet. Test mode writes an audit entry but never mutates live requests.', [{ label: 'Back to builder', action: () => this.openAutomation() }]) });
    choices.push({ label: 'Close builder', action: () => this.closePanel() });
    this.openPanel('AUTOMAYHEM / CONFIRMATION RULE', `TRIGGER: request status changes\nCONDITION: category = hardware\nACTION: set status = Awaiting Approval\nGUARD: ${campaign.automationGuard ? 'status is not already Awaiting Approval' : 'none — the action re-triggers its own watched field'}\nBUDGET: ${campaign.automationRunsToday}/${campaign.automationBudget} runs today${campaign.automationEnabled ? ' · ENABLED' : ' · DISABLED'}`, choices, 'AUTOMAYHEM / TRIGGER → CONDITION → ACTION');
  }

  private openRovo(): void {
    const result = campaign.rovoAnswer('lead');
    const sourceList = result.sourceIds.length ? result.sourceIds.join(', ') : 'no accessible source';
    const choices: Choice[] = [];
    if (result.sourceIds.length) choices.push({ label: `Verify cited source trail: ${sourceList}`, tone: 'good', action: () => {
      const verified = campaign.verifyRovoClaim('lead', result.sourceIds);
      if (verified.ok && this.tutorialStep === 5) {
        this.tutorialStep = 6;
        this.lastTutorialStep = 6;
        this.showTutorialDialogue([
          { title: 'Source checked. Nice work.', text: 'The current guide supports the request fields. It says nothing about a default office.' },
          { title: 'You have the basics', text: 'I’ll be nearby. Press T to ask me for a reminder; use Esc to advance work or review the day.' },
        ]);
        return;
      }
      this.openPanel(verified.ok ? 'SOURCE VERIFIED' : 'VERIFICATION BLOCKED', verified.ok ? `The current guide supports employee, department, laptop type and business justification. It does not support the “default office” assumption. Confidence ${result.confidence}% is not proof.${this.tutorialStep === 6 ? '\n\nTUTORIAL COMPLETE: Queue triage and safe automation are optional next stops.' : ''}` : verified.reason ?? 'Check the authoritative source.', [{ label: 'Close', action: () => this.closePanel() }], 'ROVOLUTION / SOURCE TRACE');
    } });
    choices.push({ label: 'Accept the unsupported “default office” assumption', tone: 'bad', action: () => {
      campaign.acceptUnverifiedRovoSuggestion();
      this.openPanel('PLAUSIBLE IS NOT VERIFIED', 'The current page does not say delivery defaults to one office. Quality fell and process debt rose. The mistake can still be corrected by linking and checking the source.', [{ label: 'Open ConFlooence', tone: 'good', action: () => this.openWiki() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Close assistant', action: () => this.closePanel() });
    this.openPanel('ROVOLUTION / SOURCE-AWARE SUMMARY', `${result.answer}\n\nCONFIDENCE ${result.confidence}% · SOURCES ${result.sourceIds.length} · ACCESS ${result.sourceIds.length ? 'allowed' : 'restricted'} · ${result.verified ? 'PROJECT SOURCE LINKED' : 'NOT YET VERIFIED'}`, choices, 'AI SUGGESTION / VERIFY BEFORE USE');
  }

  private async animateAreaVisit(area: 'MEET' | 'COFFEE' | 'RECHARGE', cue: string, color: string): Promise<void> {
    if (this.modalOpen || this.transitionActive || !this.player) return;
    this.transitionActive = true;
    this.modalOpen = true;
    const player = this.player;
    const startY = player.y;
    player.setVelocity(0);
    player.anims.stop();
    player.setFrame(0);
    const tag = this.addText(player.x, player.y - 22, cue, { fontFamily: 'Arial, sans-serif', fontSize: '7px', color, fontStyle: 'bold', stroke: '#172b4d', strokeThickness: 2 }).setOrigin(0.5).setDepth(HUD_DEPTH - 1);
    const pulse = this.add.circle(player.x, player.y - 8, 3, area === 'COFFEE' ? 0xf5bd43 : area === 'MEET' ? 0x9dd6f5 : 0x9ed8be, 0.65).setDepth(HUD_DEPTH - 2);
    await Promise.all([
      new Promise<void>((resolve) => this.tweens.add({
        targets: player,
        y: startY - (area === 'RECHARGE' ? 3 : 1),
        angle: area === 'MEET' ? -3 : area === 'COFFEE' ? 2 : 0,
        duration: 320,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: 2,
        onUpdate: () => player.body?.updateFromGameObject(),
        onComplete: () => resolve(),
      })),
      new Promise<void>((resolve) => this.tweens.add({
        targets: [tag, pulse],
        y: '-=10',
        alpha: 0,
        scale: area === 'RECHARGE' ? 2.2 : 1.8,
        duration: 1050,
        ease: 'Sine.easeOut',
        onComplete: () => resolve(),
      })),
    ]);
    tag.destroy();
    pulse.destroy();
    player.setY(startY).setAngle(0);
    player.body?.updateFromGameObject();
    this.modalOpen = false;
    this.transitionActive = false;
  }

  private openExitConfirmation(): void {
    const remaining = campaign.minutesRemaining;
    const timeNote = remaining > 0
      ? `${Math.floor(remaining / 60)}h ${remaining % 60}m remain. Leaving now files the day report and simulates the remaining work ticks.`
      : 'The workday is complete. Leaving files the day report.';
    this.openPanel('OFFICE EXIT / FILE DAY REPORT', `${timeNote}\n\nYour progress carries forward. You can stay in the office and continue planning instead.`, [
      { label: 'Leave and file day report', tone: 'good', action: () => { void this.endDay(); } },
      { label: 'Stay in the office', action: () => this.closePanel() },
    ], 'OFFICE / CENTRAL EXIT');
  }

  private openPause(): void {
    this.openPanel('PAUSED / A MOMENT OF CALM', `Day ${campaign.day} · ${campaign.clockLabel} · ${Math.floor(campaign.minutesRemaining / 60)}h ${campaign.minutesRemaining % 60}m left today.\nTime advances while you make changes. The team works and service clocks run each hour.`, [
      { label: 'Resume work', tone: 'good', action: () => this.closePanel() },
      { label: 'Advance time to the next hour', action: () => {
        audioManager.playSfx('clock');
        const report = campaign.advanceWorkTick();
        this.refreshHud();
        if (campaign.minutesRemaining === 0) { void this.endDay(); return; }
        const progress = report.progress.map((entry) => `${entry.developerId} · ${entry.itemId} ${entry.amount.toFixed(2)}h of estimated work completed${entry.completed ? ' · Review' : ''}`).join('\n');
        const events = report.events.map((event) => event.message).slice(0, 3).join('\n');
        this.openPanel(`${campaign.clockLabel} / ${campaign.minutesRemaining} MIN LEFT`, [progress, events].filter(Boolean).join('\n\n') || 'No assigned, actionable work progressed this hour. Check dependencies, assignee, access and blockers.', [{ label: 'Advance more time', action: () => { this.closePanel(); this.openPause(); } }, { label: 'Resume office', tone: 'good', action: () => this.closePanel() }], 'WORKDAY PROGRESS');
      } },
      { label: 'Display options', action: () => { this.closePanel(); this.scene.launch('OptionsScene', { returnTo: 'OfficeScene' }); this.scene.pause(); } },
      { label: 'Advance to next day / file report', action: () => this.endDay() },
      { label: 'Return to title', action: () => { this.closePanel(); this.scene.start('MainMenuScene'); } },
    ], 'ESC / PAUSE');
  }

  private async endDay(): Promise<void> {
    if (this.lastReport || this.transitionActive) return;
    this.lastReport = true;
    const report = campaign.finishDay();
    SaveSystem.save(campaign);
    this.transitionActive = true;
    this.clearPanel();
    this.modalOpen = true;
    this.player.setVelocity(0);
    this.questLog?.setVisible(false);
    this.lunchActive = false;
    this.lunchReturnRequested = false;
    await this.lunchMotion;
    this.coworkers.forEach((coworker) => { coworker.activityTween?.stop(); coworker.activityTween = undefined; });
    audioManager.playSfx('clockOutBell');
    await this.sendCoworkersHome();
    this.transitionActive = false;
    const requiredItems = ['LP-1', 'LP-2', 'LP-3', 'LP-4', 'LP-5', 'LP-6'];
    const accepted = requiredItems.every((id) => campaign.inspectWorkItem(id)?.status === 'Done') && campaign.docsVerified;
    const clean = campaign.quality >= 65 && campaign.morale >= 50 && campaign.processDebt <= 45;
    const ending = accepted && clean ? 'ACTUALLY SHIPPED — the portal is usable, documented and tested.' : accepted ? 'HEROIC BURNOUT — the portal shipped, but the team or process paid for the shortcut.' : campaign.delivery >= 12 && campaign.processDebt < 35 ? 'PERFECT PROCESS, NO PRODUCT — you reduced the bureaucracy; several delivery gates remain open.' : campaign.delivery > 0 ? 'DASHBOARD SHIPPED — effort moved, but acceptance or QA is still incomplete.' : 'RECOVERY PLAN — no accepted feature work yet; tomorrow starts with the visible blockers, not a mystery.';
    const highlights = report.events.filter((event) => event.delta).slice(-3).map((event) => `• ${event.message}`).join('\n');
    const unresolved = report.unresolved.slice(0, 2).join('\n');
    const body = `${ending}\n\nDELIVERY ${report.metrics.delivery} · QUALITY ${report.metrics.quality} · MORALE ${report.metrics.morale} · PROCESS DEBT ${report.metrics.processDebt}\n\n${highlights || 'No metric-changing events today.'}\n${unresolved ? `\nStill open:\n${unresolved}` : ''}`;
    const choices: Choice[] = [];
    if (campaign.day < 5) choices.push({ label: `START DAY ${campaign.day + 1} / 5`, tone: 'good', action: () => {
      if (this.transitionActive) return;
      campaign.startNextDay(); this.lastReport = false; SaveSystem.save(campaign); this.refreshHud();
      void this.transitionIntoOffice(`DAY ${campaign.day} / 5`).then(() => {
        this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, `Open work, dependencies, blockers and configuration carry forward.\nThe new workday runs from 9:00 to 17:00.\n\nReview your quest log and decide what the team should tackle.`, [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }, { label: 'Review event history', action: () => this.openPanel('CAMPAIGN EVENT HISTORY', campaign.eventHistory.slice(-5).join('\n') || 'No events recorded.', [{ label: 'Back to morning triage', action: () => this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, 'Work and configuration carry forward. Choose the next intervention.', [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }]) }]) }], 'DAY START / STATE PERSISTED');
      });
    } });
    else choices.push({ label: 'WEEK COMPLETE — RETURN TO TITLE', tone: 'good', action: () => this.scene.start('MainMenuScene') });
    choices.push({ label: 'Review office state', action: () => {
      if (this.transitionActive) return;
      void this.transitionIntoOffice().then(() => { this.lastReport = false; this.showTutorialStep(); });
    } });
    this.openPanel(`DAY ${campaign.day} / END-OF-DAY EVALUATION`, body, choices, 'DELIVERY · QUALITY · MORALE · PROCESS DEBT');
  }
}
