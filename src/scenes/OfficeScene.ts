import Phaser from 'phaser';
import { campaign, type EmployeeId } from '../systems/CampaignState';
import { SaveSystem } from '../systems/SaveSystem';

type Choice = { label: string; action: () => void; tone?: 'good' | 'bad' | 'plain' };
type Station = { x: number; y: number; label: string; action: () => void };
const MUTED = '#4d6954';
const ACCENT = '#e66c4e';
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
  private hint?: Phaser.GameObjects.Text;
  private deliveryBar?: Phaser.GameObjects.Rectangle;
  private moraleBar?: Phaser.GameObjects.Rectangle;
  private apLabel?: Phaser.GameObjects.Text;
  private dayLabel?: Phaser.GameObjects.Text;
  private nearby?: Station;
  private modalOpen = false;
  private lastReport = false;
  private tutorialStep = 0;
  private resumeCampaign = false;

  constructor() { super('OfficeScene'); }

  init(data: { resume?: boolean }): void { this.resumeCampaign = data.resume ?? false; }

  create(): void {
    if (!this.resumeCampaign || !SaveSystem.load(campaign)) campaign.reset();
    this.tutorialStep = campaign.day === 1 && campaign.tick === 0 ? 0 : 6;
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
    this.cameras.main.setViewport(0, 0, 768, 432).setZoom(2).setScroll(-192, -108);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E,SPACE,B,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    this.createHud();
    this.createStations();
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (!this.modalOpen && (event.key.toLowerCase() === 'e' || event.code === 'Space')) this.nearby?.action();
      if (event.key.toLowerCase() === 'b' && !this.modalOpen) this.openBoard();
      if (event.key === 'Escape') { if (this.modalOpen) this.closePanel(); else this.openPause(); }
    });
    this.updateHint();
    this.refreshHud();
    if (!this.resumeCampaign && campaign.day === 1 && campaign.tick === 0) this.openTutorialIntro();
    else if (this.resumeCampaign && campaign.phase === 'End of Day') this.endDay();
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
    this.nearby = this.stations.find((station) => Phaser.Math.Distance.Between(this.player.x, this.player.y, station.x, station.y) < 27);
    this.updateHint();
  }

  private drawRoom(): void {
    for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) {
      let frame = (x + y) % 4 === 0 ? 1 : 0;
      if (y === 0 || y === 13 || x === 0 || x === 23) frame = 2;
      if (y === 1 && x > 2 && x < 8) frame = 3;
      if (x === 10 && y > 2 && y < 7) frame = 4;
      this.add.image(x * 16 + 8, y * 16 + 8, 'floor', frame).setDepth(-100);
    }
    // Fluorescent spill and partition shadows keep the compact room readable.
    this.add.rectangle(190, 39, 348, 2, 0xfff0c1, 0.75).setDepth(-90);
    this.add.rectangle(192, 111, 6, 66, 0x54775a).setDepth(-90);
    this.add.rectangle(278, 111, 150, 3, 0x54775a).setDepth(-90);
    this.add.rectangle(278, 111, 3, 48, 0x54775a).setDepth(-90);
    this.add.rectangle(278, 163, 3, 42, 0x54775a).setDepth(-90);
    this.add.rectangle(43, 119, 54, 28, 0x79a878).setDepth(-90);
    this.add.rectangle(43, 119, 52, 2, 0xe66c4e).setDepth(-89);
    this.addText(43, 119, 'MEETING\nROOM', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#fff5db', align: 'center' }).setOrigin(0.5).setDepth(-89);
    this.add.rectangle(331, 42, 43, 24, 0x34766a).setDepth(-90);
    this.addText(331, 42, 'SYSTEMS\nCORNER', { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#fff5db', align: 'center' }).setOrigin(0.5).setDepth(-89);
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
    this.addYSortedProp(46, 61, 5);
    this.addYSortedProp(151, 59, 5, 0xd8f0bf, 0.9);
    this.addYSortedProp(352, 126, 5, 0xbde6ca, 1.05);
    this.addYSortedProp(153, 183, 5, 0xe4d990, 0.82);
    this.add.image(190, 60, 'props', 8).setDepth(-80);
    this.addYSortedProp(322, 171, 9);
    this.addYSortedProp(143, 132, 7);
    this.addYSortedProp(226, 181, 6);
    this.addYSortedProp(352, 185, 4);
    // Interactive app terminals: original desk/screen raster assets, not interface clones.
    const terminals = [
      { x: 220, y: 45, app: 'JIRRATIONAL', frame: 1, color: '#b96a12' },
      { x: 280, y: 45, app: 'CONFLOOENCE', frame: 1, color: '#137f70' },
      { x: 220, y: 82, app: 'HELP.ME DESK', frame: 1, color: '#c84d38' },
      { x: 280, y: 82, app: 'AUTOMAYHEM', frame: 1, color: '#b96a12' },
      { x: 249, y: 169, app: 'ROVOLUTION', frame: 1, color: '#8055a5' },
    ];
    for (const terminal of terminals) {
      this.addYSortedProp(terminal.x, terminal.y, terminal.frame);
      this.addText(terminal.x, terminal.y + 15, terminal.app, { fontFamily: 'Arial, sans-serif', fontSize: '6px', color: terminal.color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(terminal.y + 18);
    }
    this.addYSortedProp(327, 83, 3);
  }

  private addOfficeCollisions(): void {
    // Solid desk faces and furniture leave clear walking lanes around each workstation.
    for (const y of [65, 101, 160]) this.addObstacle(87, y, 29, 10);
    // NPC collision bodies sit over the lower half of each character sprite, not their heads.
    for (const y of [62, 98, 157]) this.addObstacle(87, y - 12, 10, 10);
    for (const [x, y] of [[220, 51], [280, 51], [220, 88], [280, 88], [249, 173]]) this.addObstacle(x, y, 27, 10);
    this.addObstacle(143, 134, 27, 12); // meeting table
    this.addObstacle(46, 61, 13, 11); // plant stand
    this.addObstacle(151, 59, 12, 10);
    this.addObstacle(352, 126, 14, 12);
    this.addObstacle(153, 183, 11, 9);
    this.addObstacle(42, 177, 14, 12); // coffee machine
    this.addObstacle(226, 181, 27, 15); // server rack
    this.addObstacle(352, 185, 17, 15); // spare chair
    this.addObstacle(327, 83, 22, 16); // printer
    this.addObstacle(278, 111, 150, 4); // partition rail
    this.addObstacle(278, 132, 4, 43);
    this.addObstacle(278, 184, 4, 39);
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
    return this.add.text(x, y, text, { ...style, resolution: 4 });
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
    this.apLabel = this.addText(376, 4, '3 AP', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#ffd45c' }).setOrigin(1, 0).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(192, 207, 384, 18, 0x173a32, 0.99).setDepth(HUD_DEPTH);
    this.hint = this.addText(192, 204, '', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: ACCENT, fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(HUD_DEPTH + 1);
  }

  private createStations(): void {
    this.stations = [
      { x: 87, y: 62, label: 'Mina — Backend', action: () => this.openEmployee('mina') },
      { x: 87, y: 98, label: 'Jules — Frontend', action: () => this.openEmployee('jules') },
      { x: 87, y: 157, label: 'Ash — QA / DevOps', action: () => this.openEmployee('ash') },
      { x: 220, y: 45, label: 'Jirrational board', action: () => this.openWorkflow() },
      { x: 280, y: 45, label: 'ConFlooence search', action: () => this.openWiki() },
      { x: 220, y: 82, label: 'HELP.ME Desk queue', action: () => this.openHelpDesk() },
      { x: 280, y: 82, label: 'AutoMAYhem rules', action: () => this.openAutomation() },
      { x: 249, y: 169, label: 'RovoLution assistant', action: () => this.openRovo() },
      { x: 327, y: 83, label: 'Printer corner', action: () => this.openPrinter() },
    ];
    for (const station of this.stations) {
      this.add.zone(station.x, station.y, 30, 28).setInteractive({ useHandCursor: true }).on('pointerdown', () => station.action()).setDepth(8);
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
    if (prompts[this.tutorialStep]) { this.hint.setText(prompts[this.tutorialStep]); return; }
    this.hint.setText(this.nearby ? `E / SPACE  ${this.nearby.label.toUpperCase()}     WASD / ARROWS MOVE     ESC PAUSE` : 'WASD / ARROWS MOVE     E / SPACE INTERACT     B BOARD     ESC PAUSE');
  }

  private openTutorialIntro(): void {
    this.openPanel('FIRST DAY / QUICK TOUR', 'Lead the team: talk with developers, clear blockers at terminals, and choose a sensible task.\nWASD / arrows move · E/Space interact · click stations or choices · Esc pauses.', [
      { label: 'START THE GUIDED TUTORIAL', tone: 'good', action: () => { this.tutorialStep = 1; this.closePanel(); this.updateHint(); } },
      { label: 'Skip tutorial', action: () => { this.tutorialStep = 6; this.closePanel(); } },
    ], 'TUTORIAL / OPTIONAL BUT USEFUL');
  }

  private openTutorialNudge(title: string, body: string, nextStep: number): void {
    this.tutorialStep = nextStep;
    this.openPanel(title, body, [
      { label: 'Continue', tone: 'good', action: () => { this.closePanel(); this.updateHint(); } },
      { label: 'Skip remaining tutorial', action: () => { this.tutorialStep = 6; this.closePanel(); } },
    ], 'GUIDED TOUR / YOUR PACE');
  }

  private refreshHud(): void {
    if (this.deliveryBar) this.deliveryBar.width = Math.max(2, 44 * campaign.delivery / 100);
    if (this.moraleBar) this.moraleBar.width = Math.max(2, 32 * campaign.morale / 100);
    this.dayLabel?.setText(`DAY ${campaign.day} / 5`);
    this.apLabel?.setText(`${campaign.time} AP`);
  }

  private openPanel(title: string, body: string, choices: Choice[], eyebrow = 'ATLazian / INTERNAL SYSTEM'): void {
    this.clearPanel(); this.modalOpen = true; this.player.setVelocity(0); this.hint?.setVisible(false);
    const veil = this.add.rectangle(192, 108, 384, 216, 0x173a32, 0.97).setInteractive().setDepth(MODAL_DEPTH);
    const bg = this.add.rectangle(192, 108, 362, 176, 0xfff3d7, 1).setStrokeStyle(2, 0xe66c4e).setDepth(MODAL_DEPTH + 1);
    const head = this.add.rectangle(192, 39, 358, 36, 0x285d4f).setDepth(MODAL_DEPTH + 2);
    const tag = this.addText(22, 23, eyebrow.toUpperCase(), { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#f5bd43', letterSpacing: 1 }).setDepth(MODAL_DEPTH + 3);
    const titleText = this.addText(22, 37, title, { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#fff5db', fontStyle: 'bold' }).setDepth(MODAL_DEPTH + 3);
    const bodyText = this.addText(22, 62, body, { fontFamily: 'Arial, sans-serif', fontSize: '7.5px', color: MUTED, lineSpacing: 2, maxLines: 6, fixedWidth: 320, fixedHeight: 54, wordWrap: { width: 320 } }).setDepth(MODAL_DEPTH + 3);
    const maxRows = 5;
    const buttonTop = 128;
    const safeSpacing = 14;
    choices.slice(0, maxRows).forEach((choice, index) => {
      const y = buttonTop + index * safeSpacing;
      const color = choice.tone === 'good' ? 0x168276 : choice.tone === 'bad' ? 0xe66c4e : 0xe6a839;
      const labelColor = choice.tone === 'plain' ? '#173a32' : '#fff5db';
      const rect = this.add.rectangle(192, y, 324, 12, color).setStrokeStyle(1, 0xfff5db).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 2);
      const label = this.addText(36, y - 5, choice.label, { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: labelColor, fontStyle: 'bold', fixedWidth: 306 }).setDepth(MODAL_DEPTH + 3);
      rect.on('pointerover', () => rect.setFillStyle(choice.tone === 'good' ? 0x219b89 : choice.tone === 'bad' ? 0xf18460 : 0xf4c95c));
      rect.on('pointerout', () => rect.setFillStyle(color));
      rect.on('pointerdown', () => choice.action()); label.setInteractive().on('pointerdown', () => choice.action());
      this.panelItems.push(rect, label);
    });
    const close = this.addText(351, 23, '×', { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#ef9a80', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 3);
    close.on('pointerdown', () => this.closePanel());
    this.panelItems.push(veil, bg, head, tag, titleText, bodyText, close);
    SaveSystem.save(campaign);
  }

  private clearPanel(): void { this.panelItems.forEach((item) => item.destroy()); this.panelItems = []; }
  private closePanel(): void { this.clearPanel(); this.modalOpen = false; this.hint?.setVisible(true); this.updateHint(); }

  private openEmployee(id: EmployeeId): void {
    const names = { mina: 'Mina', jules: 'Jules', ash: 'Ash' };
    if (id === 'mina' && this.tutorialStep === 1) this.tutorialStep = 2;
    const developer = campaign.inspectDeveloper(id);
    const taskId = id === 'mina' ? 'LP-3' : id === 'jules' ? 'LP-2' : 'LP-4';
    const task = campaign.inspectWorkItem(taskId)!;
    const skills = Object.entries(developer?.skills ?? {}).map(([skill, level]) => `${skill} ${level}`).join(' · ');
    const blockers = task.blockers.map((entry) => `• ${entry.message}`).join('\n') || 'No current blocker is recorded.';
    const copy = `${skills.toUpperCase()}\nFOCUS ${developer?.focus ?? 0} · STRESS ${developer?.stress ?? 0} · CAPACITY ${developer?.capacity ?? 0}\nTASK ${task.id}: ${task.title}\nEFFORT ${task.remaining}/${task.estimate} · ${task.status}\n${blockers}`;
    const choices: Choice[] = [];
    if (task.assignee !== id && task.status !== 'Done') choices.push({
      label: `Assign ${task.id} (${task.estimate} effort · 1 AP)`, tone: 'good', action: () => {
        const result = campaign.assignTask(taskId, id);
        if (!result.ok) {
          const actions: Choice[] = [{ label: 'Review blockers', action: () => this.openEmployee(id) }];
          if (id === 'mina' && this.tutorialStep === 2) actions.unshift({ label: 'Open ConFlooence / current requirements', tone: 'good', action: () => this.openWiki() });
          this.openPanel('ASSIGNMENT NOT READY', result.reason ?? 'The task cannot be assigned yet.', actions);
          return;
        }
        if (id === 'jules' && this.tutorialStep === 4) this.openTutorialNudge('TUTORIAL / STEP 5 OF 5', 'Jules owns the form task. Ask RovoLution for a summary, then verify its source trail before trusting the answer.', 5);
        else this.openPanel('WORK ASSIGNED', `${task.id} is now owned by ${names[id]}. Remaining effort and blockers stay on the shared ticket.`, [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
      },
    });
    if (task.assignee === id && task.status === 'Ready') choices.push({ label: `Start ${task.id} via workflow`, tone: 'good', action: () => {
      const result = campaign.transitionWorkItem(task.id, 'In Progress', { id, roles: new Set(['developer']) });
      this.openPanel(result.ok ? 'WORK STARTED' : 'TRANSITION BLOCKED', result.ok ? `${task.id} is In Progress. ${names[id]} will contribute during work ticks.` : result.reason ?? 'Transition rejected.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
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
    choices.push({ label: 'Inspect blockers and dependencies (free)', action: () => this.openPanel(`${names[id]} / WORK ITEM INSPECTION`, `${task.id} dependencies: ${task.dependencies.length ? task.dependencies.join(', ') : 'none'}\nRequired skills: ${Object.keys(task.requiredSkills).join(', ')}\nLinked documents: ${task.linkedDocuments.length ? task.linkedDocuments.join(', ') : 'none'}\n\n${blockers}`, [{ label: 'Back to check-in', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]) });
    choices.push({ label: 'Browse other actionable work', action: () => {
      const candidates = [...campaign.workItems.values()].filter((item) => item.status !== 'Done' && item.status !== 'Cancelled');
      const workChoices: Choice[] = candidates.slice(0, 4).map((item) => ({
        label: `${item.id} ${item.title} · ${item.remaining} effort`,
        action: () => {
          const result = campaign.assignTask(item.id, id);
          this.openPanel(result.ok ? 'WORK ASSIGNED' : 'CANNOT ASSIGN YET', result.ok ? `${item.id} assigned to ${names[id]}. Continue to start it through Jirrational when dependencies, permission and blockers allow.` : result.reason ?? 'No change.', [{ label: 'Return to desk', action: () => this.openEmployee(id) }, { label: 'Close', action: () => this.closePanel() }]);
        },
      }));
      workChoices.push({ label: 'Back to check-in', action: () => this.openEmployee(id) });
      this.openPanel(`${names[id]} / AVAILABLE WORK`, 'Assignment requires capacity, matching skills, project access and satisfied hard dependencies. Blockers remain visible after assignment.', workChoices);
    } });
    choices.push({ label: 'Close check-in', action: () => this.closePanel() });
    this.openPanel(`${names[id]} / DESK CHECK-IN`, copy, choices, 'TEAM / DELEGATION');
  }

  private openBoard(): void {
    const board = campaign.boardItems();
    const blockerLabels: Record<string, string> = {
      requirements: 'requirements unclear', permission: 'project-admin transition', dependency: 'waiting on prerequisites',
      documentation: 'current routing source missing', 'required-field': 'unused Business Value required', 'automation-loop': 'self-triggering rule',
      access: 'assignee cannot read source', review: 'QA defect recorded',
    };
    const summary = board.visible.map((item) => `${item.id} ${item.status} · ${item.blockers[0] ? blockerLabels[item.blockers[0].code] : `${item.remaining}/${item.estimate} effort`}`).join('\n');
    const choices: Choice[] = [
      { label: 'Inspect workflow permissions and required fields', tone: 'good', action: () => this.openWorkflow() },
      { label: 'Open LP-1 requirements record', action: () => this.openWiki() },
    ];
    if (board.hiddenByStatus.length) choices.push({ label: `${board.hiddenByStatus.length} item(s) hidden by status mapping`, tone: 'bad', action: () => this.openPanel('BOARD FILTER / STATUS MAPPING', `${board.hiddenByStatus.map((item) => `${item.id} exists in ${item.status}, but that status has no mapped column.`).join('\n')}\n\nThe work items still exist; the board view is not the source of truth.`, [{ label: 'Map Needs Information column (1 AP)', tone: 'good', action: () => { const result = campaign.setBoardStatusMapped('Needs Information', true); this.openPanel(result.ok ? 'COLUMN MAPPED' : 'MAPPING NOT APPLIED', result.ok ? 'Tickets in Needs Information are visible again without changing their status.' : result.reason ?? 'No change.', [{ label: 'Back to board', action: () => this.openBoard() }]); } }, { label: 'Back to board', action: () => this.openBoard() }]) });
    choices.push({ label: 'Close board', action: () => this.closePanel() });
    this.openPanel('JIRRATIONAL / LAPTOP PROJECT BOARD', summary || 'No work items match this board view.', choices, `DAY ${campaign.day} / ${campaign.phase.toUpperCase()}`);
  }

  private openWorkflow(): void {
    const transition = campaign.workflow.get('ready-to-progress');
    const lp2 = campaign.inspectWorkItem('LP-2')!;
    const lp4 = campaign.inspectWorkItem('LP-4')!;
    const shared = campaign.sharedWorkflowImpact.join(', ');
    const choices: Choice[] = [];
    if (!campaign.workflowCopyIsolated) choices.push({ label: `Clone shared workflow for Laptop Project (1 AP) · affects ${shared}`, tone: 'good', action: () => {
      const result = campaign.isolateLaptopWorkflow();
      this.openPanel(result.ok ? 'WORKFLOW COPY CREATED' : 'CLONE NOT APPLIED', result.ok ? `${shared} remain on the original scheme. The laptop project now has a separate copy; the copy adds a small maintenance obligation.` : result.reason ?? 'No change.', [{ label: 'Continue to permission fix', tone: 'good', action: () => this.openWorkflow() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (transition?.roles.has('project-admin')) choices.push({ label: 'Allow developer role: Ready → In Progress (1 AP)', tone: 'good', action: () => {
      const result = campaign.fixDeveloperTransitionPermission();
      if (result.ok && campaign.workflowFixed && this.tutorialStep === 3) this.tutorialStep = 4;
      this.openPanel(result.ok ? 'PERMISSION UPDATED' : 'SHARED WORKFLOW PROTECTED', result.ok ? campaign.workflowFixed ? 'Both workflow blockers are fixed. The directed start transition is available and the unused field is removed.' : 'The permission is fixed. Remove dashboard-only Business Value from LP-4 to finish this workflow puzzle.' : result.reason ?? 'Change not applied.', [{ label: 'Review workflow', action: () => this.openWorkflow() }, { label: 'Back to office', action: () => this.closePanel() }]);
    } });
    if (campaign.requiredFields.has('businessValue')) choices.push({ label: 'Remove unused Business Value from LP-4 (1 AP)', tone: 'good', action: () => {
      const result = campaign.removeUnusedBusinessValueField();
      if (result.ok && campaign.workflowFixed && this.tutorialStep === 3) this.tutorialStep = 4;
      this.openPanel(result.ok ? 'FIELD REMOVED / APPROVAL RETAINED' : 'CHANGE NOT APPLIED', result.ok ? campaign.workflowFixed ? 'Both workflow blockers are fixed. Employee justification remains required.' : 'The employee justification remains. LP-2 still needs the developer transition permission.' : result.reason ?? 'No change.', [{ label: 'Back to workflow', action: () => this.openWorkflow() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Workarounds and impact details', action: () => this.openPanel('WORKFLOW / ADVANCED CHOICES', `LP-2: ${lp2.status} · ${lp2.blockers.map((entry) => entry.message).join('; ') || 'no permission blocker'}\nLP-4: ${lp4.status} · ${lp4.blockers.map((entry) => entry.message).join('; ') || 'no field blocker'}\nShared space: ${shared}`, [
      { label: 'Populate filler Business Value instead (1 AP)', tone: 'bad', action: () => { campaign.fillBusinessValueWithFiller(); this.openWorkflow(); } },
      { label: 'Ask Project Administrator to transition LP-2 (1 AP)', action: () => {
        const result = campaign.requestAdministratorWorkaround();
        this.openPanel(result.ok ? 'ONE-OFF WORKAROUND' : 'WORKAROUND UNAVAILABLE', result.ok ? 'The administrator performed the transition. It does not change developer permissions and adds a manual handoff.' : result.reason ?? 'No change.', [{ label: 'Back to workflow', action: () => this.openWorkflow() }]);
      } },
      { label: 'Back to workflow', action: () => this.openWorkflow() },
    ], 'INSPECT / CHOOSE A TRADE-OFF') });
    choices.push({ label: 'Close workflow', action: () => this.closePanel() });
    this.openPanel('JIRRATIONAL / WORKFLOW & PERMISSIONS', `LP-2 Ready → In Progress roles: ${[...(transition?.roles ?? [])].join(', ')}\nLP-4 blockers: ${lp4.blockers.map((entry) => entry.message).join('; ') || 'none'}\nScope: ${campaign.workflowCopyIsolated ? 'Laptop Project copy' : `shared with ${shared}`}\nFields retained: component, risk class and test plan.`, choices, 'JIRRATIONAL / CONFIGURATION');
  }

  private openWiki(): void {
    const docs = campaign.searchDocuments('laptop employee hardware', 'lead');
    const current = campaign.documents.get('DOC-CURRENT')!;
    const lp3 = campaign.inspectWorkItem('LP-3')!;
    const choices: Choice[] = [
      { label: `${current.title} — ${current.owner} — current, linked to LP-3`, tone: 'good', action: () => this.openCurrentDocument() },
      { label: 'Laptop Provisioning — 2022 — superseded', tone: 'bad', action: () => this.openPanel('STALE SOURCE / PROVENANCE', 'Owned by a former IT owner and routes to a retired queue. Search ranking is not proof of freshness.', [{ label: 'Back to search', action: () => this.openWiki() }]) },
      { label: 'Hardware Requests — Contractors — different audience', action: () => this.openPanel('WRONG AUDIENCE', 'This page is current, but it describes contractor onboarding rather than employee laptop requests.', [{ label: 'Back to search', action: () => this.openWiki() }]) },
    ];
    if (lp3.assignee && !current.readableBy.has(lp3.assignee)) choices.push({ label: `Grant ${lp3.assignee} current-page access (1 AP)`, tone: 'good', action: () => {
      const result = campaign.grantDocumentAccess('DOC-CURRENT', lp3.assignee as EmployeeId);
      this.openPanel(result.ok ? 'ACCESS GRANTED' : 'ACCESS NOT CHANGED', result.ok ? `${lp3.assignee} can now read the authoritative employee routing map.` : result.reason ?? 'No change.', [{ label: 'Back to document', action: () => this.openCurrentDocument() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    choices.push({ label: 'Close search', action: () => this.closePanel() });
    this.openPanel('CONFLOOENCE / DOCUMENT ARCHAEOLOGY', `${docs.length} plausible pages. Compare ownership, audience, freshness and linked tickets.\nLP-3 blocker: ${lp3.blockers.find((entry) => entry.code === 'documentation')?.message ?? 'source linked'}`, choices, 'CONFLOOENCE / PROVENANCE');
  }

  private openCurrentDocument(): void {
    const lp1 = campaign.inspectWorkItem('LP-1')!;
    const lp3 = campaign.inspectWorkItem('LP-3')!;
    const acceptedFields = lp1.satisfiedCriteria.includes('business justification');
    const choices: Choice[] = [];
    if (!lp1.linkedDocuments.includes('DOC-CURRENT')) choices.push({ label: 'Link source to LP-1 (1 AP)', tone: 'good', action: () => {
      const result = campaign.linkAuthoritativeDocument('DOC-CURRENT', 'LP-1', 'lead');
      this.openPanel(result.ok ? 'SOURCE LINKED' : 'LINK BLOCKED', result.ok ? 'LP-1 now has current provenance. Confirm the required request fields as a separate task action.' : result.reason ?? 'No change.', [{ label: 'Confirm request fields (1 AP)', tone: 'good', action: () => this.confirmRequirements() }, { label: 'Back to source', action: () => this.openCurrentDocument() }]);
    } });
    if (lp1.linkedDocuments.includes('DOC-CURRENT') && !acceptedFields) choices.push({ label: 'Confirm employee, department, laptop type and justification (1 AP)', tone: 'good', action: () => this.confirmRequirements() });
    if (!lp3.linkedDocuments.includes('DOC-CURRENT')) choices.push({ label: `Link routing map to LP-3 (1 AP)`, tone: 'good', action: () => {
      const result = campaign.linkAuthoritativeDocument('DOC-CURRENT', 'LP-3', 'lead');
      this.openPanel(result.ok ? 'ROUTING SOURCE LINKED' : 'LINK / ACCESS BLOCKED', result.ok ? 'LP-3 now cites the employee category-to-queue map.' : result.reason ?? 'No change.', [{ label: 'Review access or task owner', action: () => this.openWiki() }, { label: 'Close', action: () => this.closePanel() }]);
    } });
    if (!campaign.documents.get('DOC-OLD')?.superseded) choices.push({ label: 'Mark 2022 copy superseded (1 AP)', action: () => {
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
    if (parent && !campaign.requestsTriaged) choices.push({ label: `Link duplicates under ${parent.id}; preserve requesters; send update (1 AP)`, tone: 'good', action: () => {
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
      { label: `${campaign.automationGuard ? '✓' : '□'} Toggle guard: status is not already Awaiting Approval (1 AP)`, tone: 'good', action: () => { campaign.configureAutomationGuard(!campaign.automationGuard); this.openAutomation(); } },
      { label: 'Dry-run on 3 requests (free; no live changes)', action: () => {
        const test = campaign.testConfirmationAutomation(['HD-421', 'HD-422', 'HD-423']);
        this.openPanel(test.safe ? 'DRY RUN / SAFE SAMPLE' : 'DRY RUN / LOOP PREVENTED', `${test.checked} checked · ${test.actions} action(s) · ${test.noAction} no action · ${test.loops} loop(s).\n${test.detail}\n\nLive request state was not changed.`, [{ label: 'Back to rule', action: () => this.openAutomation() }], 'AUTOMAYHEM / AUDIT LOG');
      } },
    ];
    if (!campaign.automationEnabled) choices.push({ label: `${campaign.automationGuard ? 'Enable tested rule' : 'Enable anyway (risky)'} (1 AP)`, tone: campaign.automationGuard ? 'good' : 'bad', action: () => {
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
      if (verified.ok && this.tutorialStep === 5) this.tutorialStep = 6;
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
    this.openPanel('PAUSED / A MOMENT OF CALM', `Phase: ${campaign.phase} · Work tick ${campaign.tick} · ${campaign.ticksRemaining} work tick(s) remain · ${campaign.time} action point(s) remain.\nThe build is not on fire. The queue is merely smouldering.`, [
      { label: 'Resume work', tone: 'good', action: () => this.closePanel() },
      { label: 'Advance one work tick (free)', action: () => {
        const report = campaign.advanceWorkTick();
        const progress = report.progress.map((entry) => `${entry.developerId} · ${entry.itemId} +${entry.amount.toFixed(2)} effort${entry.completed ? ' · Review' : ''}`).join('\n');
        const events = report.events.map((event) => event.message).slice(0, 3).join('\n');
        this.openPanel(`WORK TICK ${report.tick} / ${campaign.ticksRemaining} LEFT`, [progress, events].filter(Boolean).join('\n\n') || 'No assigned, actionable work progressed this tick. Check dependencies, assignee, access and blockers.', [{ label: 'Advance another tick', action: () => { this.closePanel(); this.openPause(); } }, { label: 'Resume office', tone: 'good', action: () => this.closePanel() }], 'DETERMINISTIC WORK SIMULATION');
        this.refreshHud();
      } },
      { label: 'Display options', action: () => { this.closePanel(); this.scene.launch('OptionsScene', { returnTo: 'OfficeScene' }); this.scene.pause(); } },
      { label: 'End the workday / file report', action: () => this.endDay() },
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
      this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, `Open work, dependencies, blockers and configuration carry forward.\nWork ticks reset to ${campaign.ticksPerDay}; action points reset to ${campaign.actionPointsPerDay}.\n\nReview the board, inspect the event history, then decide what the team should tackle.`, [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }, { label: 'Review event history', action: () => this.openPanel('CAMPAIGN EVENT HISTORY', campaign.eventHistory.slice(-5).join('\n') || 'No events recorded.', [{ label: 'Back to morning triage', action: () => this.openPanel(`DAY ${campaign.day} / MORNING TRIAGE`, 'Work and configuration carry forward. Choose the next intervention.', [{ label: 'Begin planning', tone: 'good', action: () => this.closePanel() }]) }]) }], 'DAY START / STATE PERSISTED');
    } });
    else choices.push({ label: 'WEEK COMPLETE — RETURN TO TITLE', tone: 'good', action: () => this.scene.start('MainMenuScene') });
    choices.push({ label: 'Review office state', action: () => { this.closePanel(); this.lastReport = false; } });
    this.openPanel(`DAY ${campaign.day} / END-OF-DAY EVALUATION`, body, choices, 'DELIVERY · QUALITY · MORALE · PROCESS DEBT');
  }
}
