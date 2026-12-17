import Phaser from 'phaser';
import { campaign, type EmployeeId } from '../systems/CampaignState';
import { SaveSystem } from '../systems/SaveSystem';
import { TutorialDialogue, type TutorialPage } from '../ui/TutorialDialogue';
import { WorkerDialogue } from '../ui/WorkerDialogue';
import { getWorkerAdvice } from '../systems/WorkerAdvice';
import { QuestLog } from '../ui/QuestLog';
import { JirrationalBoard } from '../ui/JirrationalBoard';
import { nextStep, type GuidanceTarget } from '../systems/Guidance';
import type { WorkItem } from '../systems/GameplaySimulation';

type Choice = { label: string; action: () => void; tone?: 'good' | 'bad' | 'plain' };
type Station = { x: number; y: number; label: string; action: () => void };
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
  private hint?: Phaser.GameObjects.Text;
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
  private board?: JirrationalBoard;
  private boardKeyHandler?: (event: KeyboardEvent) => void;
  private objectiveMarker?: Phaser.GameObjects.Image;
  private objectiveLabel?: Phaser.GameObjects.Text;
  private resumeCampaign = false;

  constructor() { super('OfficeScene'); }

  init(data: { resume?: boolean }): void { this.resumeCampaign = data.resume ?? false; }

  create(): void {
    const restored = this.resumeCampaign && SaveSystem.load(campaign);
    if (!restored) campaign.reset();
    const tutorial = restored ? SaveSystem.loadTutorial() : null;
    this.tutorialStep = tutorial?.step ?? (restored ? 6 : 0);
    this.lastTutorialStep = tutorial?.lastShown ?? this.tutorialStep;
    this.tutorialDialogue = undefined;
    this.tutorialKeyHandler = undefined;
    this.workerDialogue = undefined;
    this.workerKeyHandler = undefined;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearPanel();
      this.dismissBoard();
      this.questLog?.destroy();
      this.questLog = undefined;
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
    this.cameras.main.setBackgroundColor('#dce5b5');
    this.anims.create({ key: 'walk', frames: this.anims.generateFrameNumbers('player', { start: 0, end: 3 }), frameRate: 7, repeat: -1 });
    for (const id of ['mina', 'jules', 'ash']) this.anims.create({ key: `${id}-idle`, frames: this.anims.generateFrameNumbers(id, { start: 0, end: 1 }), frameRate: 2, repeat: -1 });
    this.drawRoom();
    this.walls = this.physics.add.staticGroup();
    this.obstacles = this.physics.add.staticGroup();
    this.addWall(8, 108, 16, 216); this.addWall(376, 108, 16, 216);
    this.addWall(192, 8, 368, 16); this.addWall(192, 210, 368, 12);
    this.drawPropsAndTeam();
    this.addOfficeCollisions();
    this.player = this.physics.add.sprite(180, 177, 'player', 0).setDepth(this.feetDepth(177, 32)).setCollideWorldBounds(true).setBounce(0);
    this.player.body?.setSize(12, 13).setOffset(6, 18);
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.obstacles);
    this.physics.world.setBounds(0, 0, 384, 216);
    this.cameras.main.setViewport(0, 0, 1536, 864).setZoom(4).setScroll(-576, -324);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E,SPACE,B,Q,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    this.createHud();
    this.createStations();
    this.createWayfinding();
    const shell = document.getElementById('game-shell');
    if (shell) this.questLog = new QuestLog(campaign, shell, (open) => {
      this.modalOpen = open;
      if (open) this.player.setVelocity(0);
      this.hint?.setVisible(!open);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.tutorialDialogue || this.workerDialogue) return;
      if (!this.modalOpen && (event.key.toLowerCase() === 'e' || event.code === 'Space')) this.nearby?.action();
      if (event.key.toLowerCase() === 'b' && !this.modalOpen) this.openBoard();
      if (event.key.toLowerCase() === 'q' && !this.modalOpen) this.questLog?.setOpen(true);
      if (event.key.toLowerCase() === 't' && !this.modalOpen) this.showTutorialStep(true);
      if (event.key === 'Escape') { if (this.modalOpen) this.closePanel(); else this.openPause(); }
    });
    this.updateHint();
    this.refreshHud();
    if (!restored && campaign.day === 1 && campaign.tick === 0) this.openTutorialIntro();
    else if (restored && (campaign.phase === 'End of Day' || campaign.minutesRemaining === 0)) this.endDay();
  }

  update(): void {
    if (!this.player || this.modalOpen) { this.player?.setVelocity(0); return; }
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    const up = this.cursors.up.isDown || this.keys.W.isDown;
    const down = this.cursors.down.isDown || this.keys.S.isDown;
    const speed = 75;
    this.player.setVelocity((Number(right) - Number(left)) * speed, (Number(down) - Number(up)) * speed);
    this.player.setDepth(this.feetDepth(this.player.y, this.player.displayHeight));
    if (this.player.body?.velocity.length()) this.player.play('walk', true);
    else { this.player.anims.stop(); this.player.setFrame(0); }
    if (this.player.body?.velocity.x) this.player.setFlipX(this.player.body.velocity.x < 0);
    this.refreshHud();
    this.nearby = this.stations.reduce<Station | undefined>((closest, station) => {
      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, station.x, station.y);
      return distance < 27 && (!closest || distance < Phaser.Math.Distance.Between(this.player.x, this.player.y, closest.x, closest.y)) ? station : closest;
    }, undefined);
    this.updateWayfinding();
    this.updateHint();
  }

  private drawRoom(): void {
    for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) {
      const frame = (x >= 8 && x <= 11) || (y >= 7 && y <= 9 && x >= 8 && x <= 21) ? 5 : (x + y) % 2 === 0 ? 0 : 1;
      this.add.image(x * 16 + 8, y * 16 + 8, 'floor', frame).setDepth(-100);
    }
    // The light oak spine and cross-aisle are entirely walkable; furniture stays outside them.
    this.add.rectangle(160, 116, 64, 170, 0xe9d5a9, 0.24).setDepth(-96);
    this.add.rectangle(252, 128, 180, 34, 0xe9d5a9, 0.24).setDepth(-96);
    for (let y = 43; y < 194; y += 14) this.add.rectangle(160, y, 2, 5, 0xf9eed1, 0.45).setDepth(-95);
    for (let x = 190; x < 330; x += 16) this.add.rectangle(x, 128, 6, 1, 0xf9eed1, 0.4).setDepth(-95);

    // Solid architectural edges match the physics boundaries; no hidden partition walls.
    this.add.rectangle(192, 23, 352, 14, 0x3e6154).setDepth(-85);
    this.add.rectangle(192, 30, 352, 2, 0xe4c28b).setDepth(-84);
    for (const x of [8, 376]) {
      this.add.rectangle(x, 108, 16, 216, 0x405e51).setDepth(-85);
      this.add.rectangle(x === 8 ? 15 : 369, 108, 2, 216, 0xd4b885).setDepth(-84);
      for (let y = 38; y < 198; y += 24) this.add.rectangle(x, y, 12, 1, 0x769083).setDepth(-83);
    }
    this.add.rectangle(192, 207, 352, 6, 0x405e51).setDepth(-85);
    this.add.rectangle(192, 203, 352, 2, 0xd4b885).setDepth(-84);

    // Area rugs and subtle inset details distinguish collaboration and lounge zones.
    this.add.rectangle(43, 123, 46, 37, 0x527d6c).setStrokeStyle(1, 0xd8be88).setDepth(-92);
    this.add.rectangle(43, 123, 39, 30).setStrokeStyle(1, 0x86a791).setDepth(-91);
    this.add.rectangle(341, 170, 48, 42, 0x6d9c87).setStrokeStyle(1, 0xe2c895).setDepth(-92);
    this.add.rectangle(341, 170, 41, 35).setStrokeStyle(1, 0xabc4a2).setDepth(-91);
    this.add.rectangle(42, 178, 36, 27, 0x8eaa91, 0.6).setStrokeStyle(1, 0xe5ca9d).setDepth(-92);
    this.addText(42, 193, 'COFFEE', { fontSize: '5px', color: '#365e50', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.add.rectangle(250, 169, 40, 27, 0x88aa99, 0.55).setStrokeStyle(1, 0xdcc89c).setDepth(-92);
    this.add.rectangle(331, 44, 49, 17, 0x315e53).setStrokeStyle(1, 0x9ac4a3).setDepth(-80);
    this.addText(331, 44, 'THE STUDIO', { fontSize: '6px', color: '#f5e4bd', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.addText(42, 145, 'MEET', { fontSize: '5px', color: '#e5e9cf', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    this.addText(342, 192, 'RECHARGE', { fontSize: '5px', color: '#ecedcf', fontStyle: 'bold' }).setOrigin(0.5).setDepth(-79);
    // Framed glass windows and warm pendant strips along the back wall.
    for (const x of [38, 58, 78, 98, 118]) {
      this.add.rectangle(x, 25, 18, 8, 0x9fc6b2).setStrokeStyle(1, 0x294e46).setDepth(-82);
      this.add.rectangle(x - 5, 23, 5, 1, 0xe4edce, 0.8).setDepth(-81);
    }
    for (const x of [140, 205, 264, 323]) {
      this.add.rectangle(x, 33, 18, 2, 0xf8e2a4).setDepth(-80);
      this.add.rectangle(x, 35, 12, 1, 0xffe6a3, 0.4).setDepth(-80);
    }
  }

  private drawPropsAndTeam(): void {
    const desks = [{ x: 87, y: 62, id: 'mina', name: 'MINA' }, { x: 87, y: 98, id: 'jules', name: 'JULES' }, { x: 87, y: 157, id: 'ash', name: 'ASH' }];
    for (const desk of desks) {
      this.addYSortedProp(desk.x, desk.y, 0);
      const character = this.add.sprite(desk.x, desk.y - 23, desk.id, 0);
      character.setDepth(this.feetDepth(character.y, character.displayHeight));
      character.play(`${desk.id}-idle`);
      this.addText(desk.x, desk.y + 15, desk.name, { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#173a32', fontStyle: 'bold' }).setOrigin(0.5).setDepth(desk.y + 20);
    }
    this.addYSortedProp(42, 177, 4);
    this.addYSortedProp(42, 61, 5);
    this.addYSortedProp(351, 118, 5);
    this.addYSortedProp(43, 122, 7);
    this.addYSortedProp(343, 169, 12);
    this.addYSortedProp(317, 182, 13);
    this.addYSortedProp(354, 75, 11);
    this.addYSortedProp(348, 142, 6);
    this.add.image(188, 54, 'props', 14).setDepth(-78);
    this.add.image(118, 37, 'props', 10).setDepth(-78);
    // Interactive app terminals: original desk/screen raster assets, not interface clones.
    const terminals = [
      { x: 220, y: 45, app: 'BOARD [B]', frame: 1, color: '#4b3924' },
      { x: 280, y: 45, app: 'CONFLOOENCE', frame: 1, color: '#137f70' },
      { x: 220, y: 82, app: 'HELP.ME DESK', frame: 1, color: '#c84d38' },
      { x: 280, y: 82, app: 'AUTOMAYHEM', frame: 1, color: '#b96a12' },
      { x: 249, y: 169, app: 'ROVOLUTION', frame: 1, color: '#8055a5' },
    ];
    for (const terminal of terminals) {
      this.addYSortedProp(terminal.x, terminal.y, terminal.frame);
      this.addText(terminal.x, terminal.y + 15, terminal.app, { fontFamily: 'Arial, sans-serif', fontSize: '6px', color: terminal.color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(terminal.y + 18);
    }
    this.add.image(199, 60, 'ui-icons', 0).setDepth(HUD_DEPTH - 1);
    this.add.image(253, 60, 'ui-icons', 1).setDepth(HUD_DEPTH - 1);
    this.add.image(253, 97, 'ui-icons', 3).setDepth(HUD_DEPTH - 1);
    this.addYSortedProp(327, 83, 3);
    this.addOfficeAmbience();
  }

  private addOfficeAmbience(): void {
    // Screens update at different speeds, keeping the room alive without flashing.
    const screens: Array<[number, number, number]> = [[220, 45, 0x9be8c6], [280, 45, 0xf0d08d], [220, 82, 0xe9ad90], [280, 82, 0xb7d2ef], [249, 169, 0xd9b7e5]];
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
    for (const y of [65, 101, 160]) this.addObstacle(87, y, 29, 10);
    // NPC collision bodies sit over the lower half of each character sprite, not their heads.
    for (const y of [62, 98, 157]) this.addObstacle(87, y - 12, 10, 10);
    for (const [x, y] of [[220, 51], [280, 51], [220, 88], [280, 88], [249, 173]]) this.addObstacle(x, y, 27, 10);
    this.addObstacle(43, 124, 26, 10); // collaboration table
    this.addObstacle(42, 63, 12, 9); // planter
    this.addObstacle(351, 120, 12, 9);
    this.addObstacle(42, 177, 14, 12); // coffee machine
    this.addObstacle(343, 172, 26, 11); // lounge sofa
    this.addObstacle(317, 187, 10, 5); // lamp base
    this.addObstacle(348, 145, 20, 10); // server rack
    this.addObstacle(327, 83, 22, 16); // printer
    this.addObstacle(354, 78, 18, 10); // storage shelf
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
    this.add.rectangle(192, 10, 384, 20, 0x173a32, 0.99).setDepth(HUD_DEPTH);
    this.addText(7, 4, 'STATUS: BLOCKED', { fontFamily: 'Arial, sans-serif', fontSize: '9px', color: '#fff5db', fontStyle: 'bold' }).setDepth(HUD_DEPTH + 1);
    this.dayLabel = this.addText(100, 4, 'DAY 1 / 5', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#ffd45c' }).setDepth(HUD_DEPTH + 1);
    this.addText(154, 4, 'DELIVERY', { fontFamily: 'Arial, sans-serif', fontSize: '5px', color: '#d8e6bd' }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(210, 9, 44, 5, 0x54775a).setDepth(HUD_DEPTH + 1);
    this.deliveryBar = this.add.rectangle(210, 9, 2, 3, 0xf07855).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.addText(263, 4, 'MORALE', { fontFamily: 'Arial, sans-serif', fontSize: '5px', color: '#d8e6bd' }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(316, 9, 32, 5, 0x54775a).setDepth(HUD_DEPTH + 1);
    this.moraleBar = this.add.rectangle(316, 9, 25, 3, 0xf5bd43).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.clockLabel = this.addText(376, 4, '9:00', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#ffd45c' }).setOrigin(1, 0).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(192, 207, 384, 18, 0x173a32, 0.99).setDepth(HUD_DEPTH);
    const boardButton = this.add.rectangle(46, 207, 49, 14, 0xd2a15f).setInteractive({ useHandCursor: true }).setDepth(HUD_DEPTH + 1);
    const boardLabel = this.addText(46, 207, 'B  BOARD', { fontSize: '7px', color: '#25382e', fontStyle: 'bold' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2);
    boardButton.on('pointerdown', () => { if (!this.modalOpen) this.openBoard(); });
    boardButton.on('pointerover', () => boardButton.setFillStyle(0xe8c08a)); boardButton.on('pointerout', () => boardButton.setFillStyle(0xd2a15f));
    boardLabel.setInteractive({ useHandCursor: true }).on('pointerdown', () => { if (!this.modalOpen) this.openBoard(); });
    this.hint = this.addText(222, 204, '', { fontSize: '7px', color: '#f5e4ba', fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(HUD_DEPTH + 1);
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
      board: [239, 43], wiki: [299, 43], mina: [105, 54], jules: [105, 91], ash: [105, 150],
      desk: [238, 80], automation: [299, 80], rovo: [268, 166],
    };
    const guidedTarget: GuidanceTarget | undefined = this.tutorialStep === 1 ? 'mina' : this.tutorialStep === 2 ? 'wiki' : this.tutorialStep === 3 ? 'board' : this.tutorialStep === 4 ? 'jules' : this.tutorialStep === 5 ? 'rovo' : undefined;
    const target = campaign.minutesRemaining <= 0 ? 'pause' : guidedTarget ?? suggestion.target;
    const guidedObjectives: Partial<Record<GuidanceTarget, string>> = { mina: 'Speak to Mina', wiki: 'Find the current guide', board: 'Inspect the workflow', jules: 'Assign the form to Jules', rovo: 'Verify RovoLution’s source' };
    const destination = positions[target];
    this.objectiveMarker?.setVisible(!!destination);
    if (destination) this.objectiveMarker?.setPosition(...destination);
    const objective = campaign.minutesRemaining <= 0 ? suggestion.objective : guidedTarget ? guidedObjectives[guidedTarget] ?? suggestion.objective : suggestion.objective;
    this.objectiveLabel?.setText(`NEXT  ·  ${objective.toUpperCase()}${target === 'pause' ? '  [ESC]' : ''}`);
  }

  private createStations(): void {
    this.stations = [
      { x: 87, y: 62, label: 'Mina — Backend', action: () => this.openEmployee('mina') },
      { x: 87, y: 98, label: 'Jules — Frontend', action: () => this.openEmployee('jules') },
      { x: 87, y: 157, label: 'Ash — QA / DevOps', action: () => this.openEmployee('ash') },
      { x: 220, y: 45, label: 'Jirrational BOARD [B]', action: () => this.openBoard() },
      { x: 280, y: 45, label: 'ConFlooence search', action: () => this.openWiki() },
      { x: 220, y: 82, label: 'HELP.ME Desk queue', action: () => this.openHelpDesk() },
      { x: 280, y: 82, label: 'AutoMAYhem rules', action: () => this.openAutomation() },
      { x: 249, y: 169, label: 'RovoLution assistant', action: () => this.openRovo() },
      { x: 327, y: 83, label: 'Printer corner', action: () => this.openPrinter() },
    ];
    for (const station of this.stations) {
      const outline = this.add.rectangle(station.x, station.y, 34, 28).setStrokeStyle(1, 0xf6d071).setVisible(false).setDepth(HUD_DEPTH - 3);
      const zone = this.add.zone(station.x, station.y, 30, 28).setInteractive({ useHandCursor: true }).setDepth(8);
      zone.on('pointerover', () => { if (!this.modalOpen) outline.setVisible(true); });
      zone.on('pointerout', () => outline.setVisible(false));
      zone.on('pointerdown', () => { outline.setVisible(false); if (!this.modalOpen) station.action(); });
    }
  }

  private updateHint(): void {
    if (!this.hint) return;
    const prompts: Record<number, string> = {
      1: 'TUTORIAL 1/5 · Walk to Mina’s desk; use WASD/arrows, then E or click.',
      2: 'TUTORIAL 2/5 · Mina is blocked on unclear requirements. Find the current guide.',
      3: 'TUTORIAL 3/5 · Fix Jirrational permission and remove the unused required field.',
      4: 'TUTORIAL 4/5 · Assign Jules the form task; inspect estimate and dependencies.',
      5: 'TUTORIAL 5/5 · Verify RovoLution’s answer against its cited source.',
    };
    if (this.nearby) { this.hint.setText(`E / SPACE  ${this.nearby.label.toUpperCase()}   ·   T HELP`); return; }
    if (prompts[this.tutorialStep]) { this.hint.setText(prompts[this.tutorialStep]); return; }
    this.hint.setText('WASD MOVE  ·  E INTERACT  ·  Q QUESTS  ·  ESC PAUSE');
  }

  private openTutorialIntro(): void {
    this.showTutorialDialogue([
      { title: 'Welcome to Atlazian', text: 'I’m Brovo. We have five working days to launch a laptop-request portal that employees can actually use.' },
      { title: 'Your job as project lead', text: 'Clarify the request, unblock the tools, assign the team and make time for testing. You don’t write the code yourself.' },
      { title: 'The Jirrational board', text: 'The board is our map of project work. Its cards show each ticket, status, owner and any blocker.' },
      { title: 'Where to find the board', text: 'Press B, click BOARD at the bottom, or use the monitor marked BOARD in the upper middle of the office.' },
      { title: 'Read a ticket', text: 'Open a card to see what is blocked and where to go next. Board → Workflow lets you inspect permissions and fields.' },
      { title: 'Explore the office', text: 'Move with WASD or arrows. Press E or Space near a desk or monitor, or click it. The gold marker points to the next step.' },
      { title: 'Get work moving', text: 'Assign an unblocked task, then start it. Developers progress each hour as you make changes or advance time from the pause menu.' },
      { title: 'Time and help', text: 'Changes take 15 minutes; inspection is free. Open the notebook or press Q for your quest log. Esc lets you advance time or start the next day.' },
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
      2: { title: 'Follow the blocker', text: 'Mina needs clear requirements. Check ConFlooence for the current employee equipment guide.' },
      3: { title: 'A workflow with opinions', text: 'Visit Jirrational. Inspect the shared workflow, fix the permission and remove the unused field.' },
      4: { title: 'Give Jules the form', text: 'Speak to Jules and assign the form once its dependencies are ready. Each assignment takes 15 minutes.' },
      5: { title: 'Trust, but verify', text: 'Ask RovoLution for a summary. Check the cited guide before accepting any confident claims.' },
      6: { title: 'You have the basics', text: 'Check the board with B and your quest log with Q. Use Esc to advance time, review the day, or open display options.' },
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
    this.hint?.setVisible(false);
    const finish = (skip: boolean) => {
      this.tutorialDialogue = undefined;
      if (this.tutorialKeyHandler) window.removeEventListener('keydown', this.tutorialKeyHandler, true);
      this.tutorialKeyHandler = undefined;
      if (skip) { this.tutorialStep = 6; this.lastTutorialStep = 6; } else onDone();
      this.modalOpen = false;
      this.questLog?.setVisible(true);
      this.hint?.setVisible(true);
      this.updateHint();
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

  private openPanel(title: string, body: string, choices: Choice[], eyebrow = 'ATLazian / INTERNAL SYSTEM'): void {
    this.clearPanel(); this.modalOpen = true; this.player.setVelocity(0); this.hint?.setVisible(false);
    this.questLog?.setVisible(false);
    const jira = /JIRRATIONAL|WORKFLOW|TRANSITION|PERMISSION|FIELD REMOVED|COLUMN MAPPED|BOARD SETTINGS|SHARED WORKFLOW|ONE-OFF WORKAROUND/i.test(`${title} ${eyebrow}`);
    const veil = this.add.rectangle(192, 108, 384, 216, 0x192521, 0.94).setInteractive().setDepth(MODAL_DEPTH);
    const bg = this.add.rectangle(192, 108, 362, 176, jira ? 0xf2f3ef : 0xf3efe1, 1).setStrokeStyle(1, jira ? 0x94a99c : 0x879485).setDepth(MODAL_DEPTH + 1);
    const head = this.add.rectangle(192, 39, 360, 36, jira ? 0x284f48 : 0x34493e).setDepth(MODAL_DEPTH + 2);
    const tag = this.addText(22, 23, eyebrow.toUpperCase(), { fontSize: '8px', color: '#e5c08b', letterSpacing: 1 }).setDepth(MODAL_DEPTH + 3);
    const titleText = this.addText(22, 37, title, { fontSize: '13px', color: '#fffaf0', fontStyle: 'bold' }).setDepth(MODAL_DEPTH + 3);
    const bodyText = this.addText(22, 62, body, { fontSize: '8px', color: '#33443a', lineSpacing: 2, maxLines: 6, fixedWidth: 320, fixedHeight: 54, wordWrap: { width: 320 } }).setDepth(MODAL_DEPTH + 3);
    const maxRows = 5;
    const buttonTop = 128;
    const safeSpacing = 14;
    let selected = 0;
    const buttons: Phaser.GameObjects.Rectangle[] = [];
    choices.slice(0, maxRows).forEach((choice, index) => {
      const y = buttonTop + index * safeSpacing;
      const color = choice.tone === 'good' ? (jira ? 0x396b58 : 0x466653) : choice.tone === 'bad' ? 0x9a5c4a : (jira ? 0xdfe7de : 0xdedbc9);
      const labelColor = choice.tone === 'good' || choice.tone === 'bad' ? '#fffaf0' : '#293c31';
      const rect = this.add.rectangle(192, y, 324, 12, color).setStrokeStyle(1, 0xb9c0ab).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 2);
      const label = this.addText(36, y - 5, `${index + 1}. ${choice.label}`, { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: labelColor, fontStyle: 'bold', fixedWidth: 306 }).setDepth(MODAL_DEPTH + 3);
      buttons.push(rect);
      rect.on('pointerover', () => { selected = index; buttons.forEach((button, i) => button.setStrokeStyle(i === selected ? 2 : 1, i === selected ? 0xc38550 : 0xb9c0ab)); rect.setFillStyle(choice.tone === 'good' ? 0x5b8067 : choice.tone === 'bad' ? 0xb4715b : 0xcacdb8); });
      rect.on('pointerout', () => rect.setFillStyle(color));
      rect.on('pointerdown', () => choice.action()); label.setInteractive().on('pointerdown', () => choice.action());
      this.panelItems.push(rect, label);
    });
    const close = this.addText(351, 23, '×', { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#ef9a80', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 3);
    close.on('pointerdown', () => this.closePanel());
    this.panelItems.push(veil, bg, head, tag, titleText, bodyText, close);
    if (buttons[0]) buttons[0].setStrokeStyle(2, 0xc38550);
    this.panelKeyHandler = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.quest-log')) return;
      if (event.repeat) return;
      const shown = choices.slice(0, maxRows);
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.closePanel(); return; }
      if (!shown.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); event.stopImmediatePropagation();
        selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        buttons.forEach((button, i) => button.setStrokeStyle(i === selected ? 2 : 1, i === selected ? 0xc38550 : 0xb9c0ab));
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
    this.clearPanel(); this.modalOpen = false; this.hint?.setVisible(true); this.updateHint();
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
    this.hint?.setVisible(false);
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

  private openBoard(): void {
    this.clearPanel();
    this.questLog?.setVisible(false);
    this.dismissBoard();
    this.modalOpen = true;
    this.player.setVelocity(0);
    this.hint?.setVisible(false);
    this.board = new JirrationalBoard(this, campaign, {
      close: () => { this.dismissBoard(); this.closePanel(); },
      workflow: () => { this.dismissBoard(); this.openWorkflow(); },
      openIssue: (item) => { this.dismissBoard(); this.openBoardNextStep(item); },
      mapStatus: (status) => {
        this.dismissBoard();
        this.openPanel('BOARD / HIDDEN STATUS', `Work in “${status}” still exists but is not mapped to a board column. Mapping it takes 15 minutes.`, [
          { label: `Map ${status} to a column (15 min)`, tone: 'good', action: () => {
            const result = campaign.setBoardStatusMapped(status, true);
            this.openPanel(result.ok ? 'COLUMN MAPPED' : 'MAPPING NOT APPLIED', result.ok ? `${status} items are visible without changing their workflow status.` : result.reason ?? 'No change.', [{ label: 'Back to board', action: () => this.openBoard() }]);
          } },
          { label: 'Back to board', action: () => this.openBoard() },
        ], 'JIRRATIONAL / BOARD SETTINGS');
      },
    });
    this.boardKeyHandler = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('.quest-log')) return;
      if (this.board?.handleKey(event)) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', this.boardKeyHandler, true);
    SaveSystem.save(campaign);
  }

  private dismissBoard(): void {
    if (this.boardKeyHandler) window.removeEventListener('keydown', this.boardKeyHandler, true);
    this.boardKeyHandler = undefined;
    this.board?.destroy();
    this.board = undefined;
  }

  private openBoardNextStep(item: WorkItem): void {
    if (item.dependencies.includes('LP-1') && campaign.inspectWorkItem('LP-1')?.status !== 'Done') this.openWiki();
    else if (item.id === 'LP-1') this.openWiki();
    else if (item.id === 'LP-2' && item.blockers.some((blocker) => blocker.code === 'permission')) this.openWorkflow();
    else if (item.id === 'LP-2') this.openEmployee('jules');
    else if (item.id === 'LP-3' && (!item.linkedDocuments.includes('DOC-CURRENT') || !campaign.documents.get('DOC-CURRENT')?.readableBy.has('mina'))) this.openWiki();
    else if (item.id === 'LP-3') this.openEmployee('mina');
    else if (item.id === 'LP-4') this.openWorkflow();
    else if (item.id === 'LP-5') this.openEmployee('ash');
    else if (item.id === 'LP-6') this.openAutomation();
    else this.openPanel(item.id, 'Inspect this item on the board and speak to its owner.', [{ label: 'Back to board', action: () => this.openBoard() }]);
  }

  private openWorkflow(): void {
    const transition = campaign.workflow.get('ready-to-progress');
    const lp2 = campaign.inspectWorkItem('LP-2')!;
    const lp4 = campaign.inspectWorkItem('LP-4')!;
    const shared = campaign.sharedWorkflowImpact.join(', ');
    const choices: Choice[] = [];
    if (!campaign.workflowCopyIsolated) choices.push({ label: `Clone shared workflow for Laptop Project (15 min) · affects ${shared}`, tone: 'good', action: () => {
      const result = campaign.isolateLaptopWorkflow();
      this.openPanel(result.ok ? 'WORKFLOW COPY CREATED' : 'CLONE NOT APPLIED', result.ok ? `${shared} remain on the original scheme. The laptop project now has a separate copy; the copy adds a small maintenance obligation.` : result.reason ?? 'No change.', [{ label: 'Continue to permission fix', tone: 'good', action: () => this.openWorkflow() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (!transition?.roles.has('developer')) choices.push({ label: 'Allow developer role: Ready → In Progress (15 min)', tone: 'good', action: () => {
      const result = campaign.fixDeveloperTransitionPermission();
      if (result.ok && campaign.workflowFixed && this.tutorialStep === 3) this.tutorialStep = 4;
      this.openPanel(result.ok ? 'PERMISSION UPDATED' : 'SHARED WORKFLOW PROTECTED', result.ok ? campaign.workflowFixed ? 'Both workflow blockers are fixed. The directed start transition is available and the unused field is removed.' : 'The permission is fixed. Remove dashboard-only Business Value from LP-4 to finish this workflow puzzle.' : result.reason ?? 'Change not applied.', [{ label: 'Review workflow', action: () => this.openWorkflow() }, { label: 'Back to office', action: () => this.closePanel() }]);
    } });
    if (campaign.approvalTransitionFields.has('businessValue')) choices.push({ label: 'Remove unused Business Value from LP-4 (15 min)', tone: 'good', action: () => {
      const result = campaign.removeUnusedBusinessValueField();
      if (result.ok && campaign.workflowFixed && this.tutorialStep === 3) this.tutorialStep = 4;
      this.openPanel(result.ok ? 'FIELD REMOVED / APPROVAL RETAINED' : 'CHANGE NOT APPLIED', result.ok ? campaign.workflowFixed ? 'Both workflow blockers are fixed. Employee justification remains required.' : 'The employee justification remains. LP-2 still needs the developer transition permission.' : result.reason ?? 'No change.', [{ label: 'Back to workflow', action: () => this.openWorkflow() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Workarounds and impact details', action: () => this.openPanel('WORKFLOW / ADVANCED CHOICES', `LP-2: ${lp2.status} · ${lp2.blockers.map((entry) => entry.message).join('; ') || 'no permission blocker'}\nLP-4: ${lp4.status} · ${lp4.blockers.map((entry) => entry.message).join('; ') || 'no field blocker'}\nShared space: ${shared}`, [
      { label: 'Populate filler Business Value instead (15 min)', tone: 'bad', action: () => { campaign.fillBusinessValueWithFiller(); this.openWorkflow(); } },
      { label: 'Ask Project Administrator to transition LP-2 (15 min)', action: () => {
        const result = campaign.requestAdministratorWorkaround();
        this.openPanel(result.ok ? 'ONE-OFF WORKAROUND' : 'WORKAROUND UNAVAILABLE', result.ok ? 'The administrator performed the transition. It does not change developer permissions and adds a manual handoff.' : result.reason ?? 'No change.', [{ label: 'Back to workflow', action: () => this.openWorkflow() }]);
      } },
      { label: 'Back to workflow', action: () => this.openWorkflow() },
    ], 'INSPECT / CHOOSE A TRADE-OFF') });
    choices.push({ label: 'Back to project board', action: () => this.openBoard() });
    this.openPanel('JIRRATIONAL / WORKFLOW & PERMISSIONS', `LP-2 Ready → In Progress roles: ${[...(transition?.roles ?? [])].join(', ')}\nLP-4 blockers: ${lp4.blockers.map((entry) => entry.message).join('; ') || 'none'}\nScope: ${campaign.workflowCopyIsolated ? 'Laptop Project copy' : `shared with ${shared}`}\nFields retained: component, risk class and test plan.`, choices, 'JIRRATIONAL / CONFIGURATION');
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
      this.openPanel(result.ok ? 'ROUTING SOURCE LINKED' : 'LINK / ACCESS BLOCKED', result.ok ? 'LP-3 now cites the employee category-to-queue map.' : result.reason ?? 'No change.', [{ label: 'Review access or task owner', action: () => this.openWiki() }, { label: 'Close', action: () => this.closePanel() }]);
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

  private openPrinter(): void {
    this.openPanel('PRINTER CORNER', 'A fresh printout says: “Please complete the mandatory mandatory-field exception form.” Someone has underlined the second mandatory.', [{ label: 'Recycle it. Keep moving.', action: () => this.closePanel() }, { label: 'Open the workflow puzzle', tone: 'good', action: () => this.openWorkflow() }], 'OFFICE / 10:17 AM');
  }

  private openPause(): void {
    this.openPanel('PAUSED / A MOMENT OF CALM', `Day ${campaign.day} · ${campaign.clockLabel} · ${Math.floor(campaign.minutesRemaining / 60)}h ${campaign.minutesRemaining % 60}m left today.\nTime advances while you make changes. The team works and service clocks run each hour.`, [
      { label: 'Resume work', tone: 'good', action: () => this.closePanel() },
      { label: 'Advance time to the next hour', action: () => {
        const report = campaign.advanceWorkTick();
        const progress = report.progress.map((entry) => `${entry.developerId} · ${entry.itemId} ${entry.amount.toFixed(2)}h of estimated work completed${entry.completed ? ' · Review' : ''}`).join('\n');
        const events = report.events.map((event) => event.message).slice(0, 3).join('\n');
        this.openPanel(`${campaign.clockLabel} / ${campaign.minutesRemaining} MIN LEFT`, [progress, events].filter(Boolean).join('\n\n') || 'No assigned, actionable work progressed this hour. Check dependencies, assignee, access and blockers.', [{ label: 'Advance more time', action: () => { this.closePanel(); this.openPause(); } }, { label: 'Resume office', tone: 'good', action: () => this.closePanel() }], 'WORKDAY PROGRESS');
        this.refreshHud();
      } },
      { label: 'Display options', action: () => { this.closePanel(); this.scene.launch('OptionsScene', { returnTo: 'OfficeScene' }); this.scene.pause(); } },
      { label: 'Advance to next day / file report', action: () => this.endDay() },
      { label: 'Return to title', action: () => { this.closePanel(); this.scene.start('MainMenuScene'); } },
    ], 'ESC / PAUSE');
  }

  private endDay(): void {
    if (this.lastReport) return;
    this.lastReport = true;
    const report = campaign.finishDay();
    const requiredItems = ['LP-1', 'LP-2', 'LP-3', 'LP-4', 'LP-5', 'LP-6'];
    const accepted = requiredItems.every((id) => campaign.inspectWorkItem(id)?.status === 'Done') && campaign.docsVerified;
    const clean = campaign.quality >= 65 && campaign.morale >= 50 && campaign.processDebt <= 45;
    const ending = accepted && clean ? 'ACTUALLY SHIPPED — the portal is usable, documented and tested.' : accepted ? 'HEROIC BURNOUT — the portal shipped, but the team or process paid for the shortcut.' : campaign.delivery >= 12 && campaign.processDebt < 35 ? 'PERFECT PROCESS, NO PRODUCT — you reduced the bureaucracy; several delivery gates remain open.' : campaign.delivery > 0 ? 'DASHBOARD SHIPPED — effort moved, but acceptance or QA is still incomplete.' : 'RECOVERY PLAN — no accepted feature work yet; tomorrow starts with the visible blockers, not a mystery.';
    const highlights = report.events.filter((event) => event.delta).slice(-3).map((event) => `• ${event.message}`).join('\n');
    const unresolved = report.unresolved.slice(0, 2).join('\n');
    const body = `${ending}\n\nDELIVERY ${report.metrics.delivery} · QUALITY ${report.metrics.quality} · MORALE ${report.metrics.morale} · PROCESS DEBT ${report.metrics.processDebt}\n\n${highlights || 'No metric-changing events today.'}\n${unresolved ? `\nStill open:\n${unresolved}` : ''}`;
    const choices: Choice[] = [];
    if (campaign.day < 5) choices.push({ label: `START DAY ${campaign.day + 1} / 5`, tone: 'good', action: () => {
      campaign.startNextDay(); this.lastReport = false;
      this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, `Open work, dependencies, blockers and configuration carry forward.\nThe new workday runs from 9:00 to 17:00.\n\nReview your quest log and decide what the team should tackle.`, [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }, { label: 'Review event history', action: () => this.openPanel('CAMPAIGN EVENT HISTORY', campaign.eventHistory.slice(-5).join('\n') || 'No events recorded.', [{ label: 'Back to morning triage', action: () => this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, 'Work and configuration carry forward. Choose the next intervention.', [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }]) }]) }], 'DAY START / STATE PERSISTED');
    } });
    else choices.push({ label: 'WEEK COMPLETE — RETURN TO TITLE', tone: 'good', action: () => this.scene.start('MainMenuScene') });
    choices.push({ label: 'Review office state', action: () => { this.closePanel(); this.lastReport = false; } });
    this.openPanel(`DAY ${campaign.day} / END-OF-DAY EVALUATION`, body, choices, 'DELIVERY · QUALITY · MORALE · PROCESS DEBT');
  }
}
