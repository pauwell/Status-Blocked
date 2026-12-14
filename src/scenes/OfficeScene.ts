import Phaser from 'phaser';
import { campaign, type EmployeeId } from '../systems/CampaignState';

type Choice = { label: string; action: () => void; tone?: 'good' | 'bad' | 'plain' };
type Station = { x: number; y: number; label: string; action: () => void };
const TEXT = '#e9f1e8';
const MUTED = '#b7cec9';
const ACCENT = '#72d0c1';
const AMBER = '#f1c15f';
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
  private nearby?: Station;
  private modalOpen = false;
  private workflowFields = { criteria: true, component: true, risk: true, business: false };
  private wikiSuperseded = false;
  private ruleGuard = true;
  private lastReport = false;
  private tutorialStep = 0;

  constructor() { super('OfficeScene'); }

  create(): void {
    campaign.reset();
    this.tutorialStep = 0;
    this.workflowFields = { criteria: true, component: true, risk: true, business: false };
    this.wikiSuperseded = false;
    this.ruleGuard = true;
    this.lastReport = false;
    this.panelItems = [];
    this.modalOpen = false;
    this.nearby = undefined;
    this.cameras.main.setBackgroundColor('#26363a');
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
    this.openTutorialIntro();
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
    this.add.rectangle(190, 39, 348, 2, 0xd7f0dc, 0.45).setDepth(-90);
    this.add.rectangle(192, 111, 6, 66, 0x26373c).setDepth(-90);
    this.add.rectangle(278, 111, 150, 3, 0x31464b).setDepth(-90);
    this.add.rectangle(278, 111, 3, 48, 0x31464b).setDepth(-90);
    this.add.rectangle(278, 163, 3, 42, 0x31464b).setDepth(-90);
    this.add.rectangle(43, 119, 54, 28, 0x3c6965).setDepth(-90);
    this.add.rectangle(43, 119, 52, 1, 0x72d0c1).setDepth(-89);
    this.addText(43, 119, 'MEETING\nROOM', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: '#d8eee0', align: 'center' }).setOrigin(0.5).setDepth(-89);
    this.add.rectangle(331, 42, 43, 24, 0x30474e).setDepth(-90);
    this.addText(331, 42, 'SYSTEMS\nCORNER', { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#d8eee0', align: 'center' }).setOrigin(0.5).setDepth(-89);
  }

  private drawPropsAndTeam(): void {
    const desks = [{ x: 87, y: 62, id: 'mina', name: 'MINA' }, { x: 87, y: 98, id: 'jules', name: 'JULES' }, { x: 87, y: 157, id: 'ash', name: 'ASH' }];
    for (const desk of desks) {
      this.addYSortedProp(desk.x, desk.y, 0);
      const character = this.add.sprite(desk.x, desk.y - 23, desk.id, 0);
      character.setDepth(this.feetDepth(character.y, character.displayHeight));
      character.play(`${desk.id}-idle`);
      this.addText(desk.x, desk.y + 15, desk.name, { fontFamily: 'Arial, sans-serif', fontSize: '7px', color: '#d8eee0', fontStyle: 'bold' }).setOrigin(0.5).setDepth(desk.y + 20);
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
      { x: 220, y: 45, app: 'JIRRATIONAL', frame: 1, color: '#f1c15f' },
      { x: 280, y: 45, app: 'CONFLOOENCE', frame: 1, color: '#72d0c1' },
      { x: 220, y: 82, app: 'HELP.ME DESK', frame: 1, color: '#e99077' },
      { x: 280, y: 82, app: 'AUTOMAYHEM', frame: 1, color: '#f1c15f' },
      { x: 249, y: 169, app: 'ROVOLUTION', frame: 1, color: '#a5bde7' },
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
    this.add.rectangle(192, 10, 384, 20, 0x19282d, 0.97).setDepth(HUD_DEPTH);
    this.addText(7, 4, 'STATUS: BLOCKED', { fontFamily: 'Arial, sans-serif', fontSize: '9px', color: TEXT, fontStyle: 'bold' }).setDepth(HUD_DEPTH + 1);
    this.addText(100, 4, 'DAY 1 / 5', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: AMBER }).setDepth(HUD_DEPTH + 1);
    this.addText(154, 4, 'DELIVERY', { fontFamily: 'Arial, sans-serif', fontSize: '5px', color: MUTED }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(210, 9, 44, 5, 0x33474a).setDepth(HUD_DEPTH + 1);
    this.deliveryBar = this.add.rectangle(210, 9, 2, 3, 0xf1c15f).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.addText(263, 4, 'MORALE', { fontFamily: 'Arial, sans-serif', fontSize: '5px', color: MUTED }).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(316, 9, 32, 5, 0x33474a).setDepth(HUD_DEPTH + 1);
    this.moraleBar = this.add.rectangle(316, 9, 25, 3, 0x72d0c1).setOrigin(0, 0.5).setDepth(HUD_DEPTH + 2);
    this.apLabel = this.addText(376, 4, '3 AP', { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: AMBER }).setOrigin(1, 0).setDepth(HUD_DEPTH + 1);
    this.add.rectangle(192, 207, 384, 18, 0x19282d, 0.98).setDepth(HUD_DEPTH);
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
      2: 'TUTORIAL 2/5 · Talk to Mina and assign her the integration task.',
      3: 'TUTORIAL 3/5 · Visit Jirrational; keep useful fields, remove dashboard clutter.',
      4: 'TUTORIAL 4/5 · Find the current provisioning guide in ConFlooence.',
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
    this.apLabel?.setText(`${campaign.time} AP`);
  }

  private openPanel(title: string, body: string, choices: Choice[], eyebrow = 'ATLazian / INTERNAL SYSTEM'): void {
    this.clearPanel(); this.modalOpen = true; this.player.setVelocity(0); this.hint?.setVisible(false);
    const veil = this.add.rectangle(192, 108, 384, 216, 0x101a1d, 1).setInteractive().setDepth(MODAL_DEPTH);
    const bg = this.add.rectangle(192, 108, 362, 176, 0x142329, 1).setStrokeStyle(2, 0x56a99f).setDepth(MODAL_DEPTH + 1);
    const head = this.add.rectangle(192, 39, 358, 36, 0x29434a).setDepth(MODAL_DEPTH + 2);
    const tag = this.addText(22, 23, eyebrow.toUpperCase(), { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: AMBER, letterSpacing: 1 }).setDepth(MODAL_DEPTH + 3);
    const titleText = this.addText(22, 37, title, { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: TEXT, fontStyle: 'bold' }).setDepth(MODAL_DEPTH + 3);
    const bodyText = this.addText(22, 62, body, { fontFamily: 'Arial, sans-serif', fontSize: '7.5px', color: MUTED, lineSpacing: 2, maxLines: 6, fixedWidth: 320, fixedHeight: 54, wordWrap: { width: 320 } }).setDepth(MODAL_DEPTH + 3);
    const maxRows = 5;
    const buttonTop = 128;
    const safeSpacing = 14;
    choices.slice(0, maxRows).forEach((choice, index) => {
      const y = buttonTop + index * safeSpacing;
      const color = choice.tone === 'good' ? 0x365e59 : choice.tone === 'bad' ? 0x704744 : 0x34484b;
      const rect = this.add.rectangle(192, y, 324, 12, color).setStrokeStyle(1, 0x58968e).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 2);
      const label = this.addText(36, y - 5, choice.label, { fontFamily: 'Arial, sans-serif', fontSize: '8px', color: TEXT, fontStyle: 'bold', fixedWidth: 306 }).setDepth(MODAL_DEPTH + 3);
      rect.on('pointerover', () => rect.setFillStyle(choice.tone === 'good' ? 0x47766e : 0x53676b));
      rect.on('pointerout', () => rect.setFillStyle(color));
      rect.on('pointerdown', () => choice.action()); label.setInteractive().on('pointerdown', () => choice.action());
      this.panelItems.push(rect, label);
    });
    const close = this.addText(351, 23, '×', { fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#ef9a80', fontStyle: 'bold' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(MODAL_DEPTH + 3);
    close.on('pointerdown', () => this.closePanel());
    this.panelItems.push(veil, bg, head, tag, titleText, bodyText, close);
  }

  private clearPanel(): void { this.panelItems.forEach((item) => item.destroy()); this.panelItems = []; }
  private closePanel(): void { this.clearPanel(); this.modalOpen = false; this.hint?.setVisible(true); this.updateHint(); }

  private openEmployee(id: EmployeeId): void {
    const names = { mina: 'Mina', jules: 'Jules', ash: 'Ash' };
    if (id === 'mina' && this.tutorialStep === 1) this.tutorialStep = 2;
    const copy = {
      mina: 'Backend / integrations. “I can wire the request flow. I will not invent what ‘done’ means.”\nFOCUS 82  ·  STRESS 34  ·  CAPACITY 2',
      jules: 'Frontend / focused UI. “One button is fine. Please stop changing which button.”\nFOCUS 76  ·  STRESS 29  ·  CAPACITY 2',
      ash: 'QA / DevOps. “I found the deployment risk. It is currently filed under ‘nice to know.’”\nFOCUS 91  ·  STRESS 21  ·  CAPACITY 1',
    };
    const label = campaign.delegated.has(id) ? 'WORK ALREADY ASSIGNED' : `ASSIGN ${id.toUpperCase()} A TASK`;
    const tutorialLine = id === 'mina' && this.tutorialStep === 2 ? '\nTUTORIAL: Mina needs clear acceptance criteria. Assign her the integration task, then fix her workflow.' : '';
    this.openPanel(`${names[id]} / DESK CHECK-IN`, copy[id] + tutorialLine, [
      { label, tone: 'good', action: () => {
        if (!campaign.delegated.has(id)) { campaign.delegated.add(id); campaign.time = Math.max(0, campaign.time - 1); campaign.morale = Math.max(0, campaign.morale - 2); }
        if (id === 'mina' && this.tutorialStep === 2) this.openTutorialNudge('TUTORIAL / STEP 3 OF 5', 'Good delegation. Now visit the Jirrational terminal. Keep acceptance criteria, component and risk class; remove only the dashboard-only business-value field.', 3);
        else this.openEmployee(id);
      } },
      { label: 'Ask for a blocker / no task assigned', action: () => this.openPanel(`${names[id]} / BLOCKER`, id === 'mina' ? 'Acceptance criteria are missing. The current workflow also asks for “business value” before anyone can test the form.' : id === 'jules' ? 'The portal UI is small, but requirements keep arriving through three different queues.' : 'I can test the deployment path once the request fields stop changing.', [{ label: 'Understood. I will fix the system.', action: () => this.closePanel() }]) },
      { label: 'Close check-in', action: () => this.closePanel() },
    ], 'TEAM / HUMAN BEINGS');
  }

  private openBoard(): void {
    const list = [
      `SB-104  Laptop request portal     ${campaign.docsVerified ? 'READY' : 'BLOCKED: requirements'}`,
      `SB-105  Request workflow          ${campaign.workflowFixed ? 'READY' : 'BLOCKED: transition fields'}`,
      `HD-421  Duplicate laptop asks     ${campaign.requestsTriaged ? 'MERGED' : 'BLOCKED: queue noise'}`,
      `OPS-018 Automation safety        ${campaign.automationSafe ? 'TESTED' : 'BLOCKED: possible loop'}`,
    ].join('\n');
    this.openPanel('JIRRATIONAL / SPRINT BOARD', `${list}\n\nFour tickets. One very small portal. No valid route from “Ready” to “Done” yet.`, [
      { label: 'Configure the workflow', tone: 'good', action: () => this.openWorkflow() },
      { label: 'Close board', action: () => this.closePanel() },
    ], 'SPACez / LAPTOP REQUESTS');
  }

  private openWorkflow(): void {
    const fields = this.workflowFields;
    const status = campaign.workflowFixed ? 'Transition published. “Ready” now has a route to “Done.”' : 'Review screen fields: keep testable requirements; drop dashboard-only “business value.”';
    this.openPanel('WORKFLOW / REQUIRED-FIELD AMBUSH', `${status}\n\n[${fields.criteria ? '✓' : ' '}] Acceptance criteria   [${fields.component ? '✓' : ' '}] Component\n[${fields.risk ? '✓' : ' '}] Risk class            [${fields.business ? '✓' : ' '}] Business value`, [
      { label: `${fields.criteria ? '✓' : '□'} Acceptance criteria — toggle`, action: () => { fields.criteria = !fields.criteria; this.openWorkflow(); } },
      { label: `${fields.component ? '✓' : '□'} Component — toggle`, action: () => { fields.component = !fields.component; this.openWorkflow(); } },
      { label: `${fields.risk ? '✓' : '□'} Risk class — toggle`, action: () => { fields.risk = !fields.risk; this.openWorkflow(); } },
      { label: `${fields.business ? '✓' : '□'} Business value — toggle`, action: () => { fields.business = !fields.business; this.openWorkflow(); } },
      { label: 'PUBLISH / TEST TRANSITION', tone: 'good', action: () => {
        if (fields.criteria && fields.component && fields.risk && !fields.business) {
          campaign.workflowFixed = true; campaign.time = Math.max(0, campaign.time - 1); campaign.processDebt = Math.max(0, campaign.processDebt - 5);
          if (this.tutorialStep === 3) this.tutorialStep = 4;
          this.openPanel('TRANSITION ACCEPTED', 'Jules can now move the ticket into Review. The payroll workflow is safely untouched: this change is scoped to the laptop-request space.' + (this.tutorialStep === 4 ? '\n\nTUTORIAL: Next, find the current provisioning requirements in ConFlooence.' : ''), [{ label: 'Back to office', action: () => this.closePanel() }]);
        } else {
          this.openPanel('TRANSITION REJECTED', fields.business ? '“Business value” is not a testable requirement and blocks the transition. Remove it; preserve acceptance criteria, component and risk class.' : 'A required field has been removed. Keep acceptance criteria, component and risk class; remove only dashboard-only business value.', [{ label: 'Revise fields', action: () => this.openWorkflow() }]);
        }
      } },
    ], 'JIRRATIONAL / WORKFLOW SCHEME');
  }

  private openWiki(): void {
    const complete = campaign.docsVerified;
    this.openPanel('CONFLOOENCE / SEARCH RESULTS', complete ? 'The current provisioning guide is linked to SB-104. Jules has access. Old copies are marked superseded.' : 'Search: “laptop provisioning guide”\nThree plausible results. Check owner, update date and ticket links before linking a page.', [
      { label: 'Laptop provisioning / v3 — IT Ops — updated yesterday', tone: 'good', action: () => {
        campaign.docsVerified = true; campaign.time = Math.max(0, campaign.time - 1); campaign.processDebt = Math.max(0, campaign.processDebt - 4);
        if (this.tutorialStep === 4) this.tutorialStep = 5;
        this.openPanel('SOURCE VERIFIED', 'Correct: v3 is owned by IT Ops, updated yesterday, and linked from the current request ticket. The contractor guide is newer-looking but for a different process.' + (this.tutorialStep === 5 ? '\n\nTUTORIAL: Ask RovoLution about the requirements, then verify its source trail.' : ''), [
          { label: this.wikiSuperseded ? '✓ Old guide marked superseded' : 'Mark the 2022 guide superseded', action: () => { this.wikiSuperseded = true; campaign.processDebt = Math.max(0, campaign.processDebt - 3); this.openWiki(); } },
          { label: 'Grant Jules access to current guide', tone: 'good', action: () => { campaign.morale = Math.min(100, campaign.morale + 3); this.openWiki(); } },
          { label: 'Back to office', action: () => this.closePanel() },
        ], 'CONFLOOENCE / PAGE HISTORY');
      } },
      { label: 'Laptop setup / 2022 — former owner — stale', tone: 'bad', action: () => this.openPanel('STALE SOURCE', 'This page predates the new device-enrollment flow. It is still the top result because it has the most links.', [{ label: 'Return to search', action: () => this.openWiki() }]) },
      { label: 'Contractor laptop checklist — People Ops', action: () => this.openPanel('WRONG AUDIENCE', 'A useful checklist for contractors, not employees. The title is doing a lot of work here.', [{ label: 'Return to search', action: () => this.openWiki() }]) },
      { label: 'Close search', action: () => this.closePanel() },
    ], 'CONFLOOENCE / DOCUMENT ARCHAEOLOGY');
  }

  private openHelpDesk(): void {
    this.openPanel('HELP.ME DESK / REQUEST QUEUE', campaign.requestsTriaged ? 'Queue is readable. HD-421 and HD-422 are merged; the urgent incident remains open until its laptop is actually delivered.' : 'Three near-identical requests are filling the queue. An urgent incident is underneath. Responding is not the same as resolving.', [
      { label: 'Merge HD-421 + HD-422; reply with status', tone: 'good', action: () => {
        campaign.requestsTriaged = true; campaign.time = Math.max(0, campaign.time - 1); campaign.morale = Math.min(100, campaign.morale + 4);
        this.openPanel('DUPLICATES MERGED', 'One employee request remains, with an internal note preserved. You sent a response (SLA met); you did not falsely resolve the still-open request.', [{ label: 'Back to queue', action: () => this.openHelpDesk() }, { label: 'Close queue', action: () => this.closePanel() }]);
      } },
      { label: 'Auto-close after 5 minutes (dashboard green)', tone: 'bad', action: () => { campaign.quality = Math.max(0, campaign.quality - 12); campaign.processDebt += 12; campaign.morale = Math.max(0, campaign.morale - 8); this.openPanel('SLA: GREEN / EMPLOYEE: STILL WAITING', 'The response timer looks great. The laptop request is now marked resolved without a laptop. Quality −12, morale −8, process debt +12.', [{ label: 'Undo and triage properly', tone: 'good', action: () => { campaign.quality += 12; campaign.processDebt -= 12; campaign.morale += 8; this.openHelpDesk(); } }, { label: 'Close queue', action: () => this.closePanel() }]); } },
      { label: 'Close queue', action: () => this.closePanel() },
    ], 'HELP.ME DESK / QUEUE 03');
  }

  private openAutomation(): void {
    this.openPanel('AUTOMAYHEM / RULE BUILDER', `TRIGGER: request updated\nCONDITION: category = laptop\nACTION: set status to “Needs info”\n\n${this.ruleGuard ? 'Guard: status is not already “Needs info”' : 'Guard: none — action re-triggers the rule'}`, [
      { label: `${this.ruleGuard ? '✓' : '□'} Add guard: status is not “Needs info”`, tone: 'good', action: () => { this.ruleGuard = !this.ruleGuard; this.openAutomation(); } },
      { label: 'TEST ON 3 SAMPLE REQUESTS', action: () => this.openPanel('TEST RUN / 3 REQUESTS', this.ruleGuard ? '3 checked · 1 action · 2 no action · 0 loops. Narrow scope, guard condition, safe result.' : '3 checked · rule changed status, which triggered itself again. Loop detected after 20 runs; monthly budget −20.', [{ label: 'Back to rule', action: () => this.openAutomation() }], 'AUTOMAYHEM / AUDIT LOG') },
      { label: 'ENABLE RULE', tone: 'good', action: () => {
        if (this.ruleGuard) { campaign.automationSafe = true; campaign.time = Math.max(0, campaign.time - 1); this.openPanel('RULE ENABLED', 'Runs only for laptop requests that are not already waiting on information. Audit log shows 1 action, 2 no-action, 0 loops.', [{ label: 'Back to office', action: () => this.closePanel() }]); }
        else { campaign.quality = Math.max(0, campaign.quality - 10); campaign.processDebt += 14; this.openPanel('RULE PAUSED / LOOP DETECTED', 'The rule re-triggered itself and consumed its tiny test budget. It is paused before touching real requests. Add a guard before enabling.', [{ label: 'Add guard', tone: 'good', action: () => { this.ruleGuard = true; this.openAutomation(); } }, { label: 'Close', action: () => this.closePanel() }]); }
      } },
      { label: 'Close builder', action: () => this.closePanel() },
    ], 'AUTOMAYHEM / RULE TEST');
  }

  private openRovo(): void {
    this.openPanel('ROVOLUTION / THREAD SUMMARY', campaign.rovoVerified ? 'Verified: the employee portal requires a device type and delivery location. Source: Laptop provisioning / v3, owned by IT Ops. Confidence: 82%.' : '“The portal probably only needs a name and a department. I found a guide saying new equipment is shipped to the default office.”\n\nCONFIDENCE 82%  ·  SOURCES 1  ·  PERMISSIONS: YOURS', [
      { label: 'Open cited source: Laptop provisioning / v3', tone: 'good', action: () => this.openPanel('SOURCE TRAIL', campaign.docsVerified ? 'Source is accessible and verified. It requires device type and delivery location; the assistant’s “default office” claim is not supported.' : 'Source title found. You still need to verify its owner and current revision in ConFlooence; search access does not prove this summary is correct.', [{ label: 'Verify against the current source', tone: 'good', action: () => { if (campaign.docsVerified) { campaign.rovoVerified = true; campaign.time = Math.max(0, campaign.time - 1); if (this.tutorialStep === 5) this.tutorialStep = 6; this.openPanel('ROVO VERIFIED', 'The source wins. Add device type and delivery location to the acceptance criteria. The confident “default office” guess is unsupported.' + (this.tutorialStep === 6 ? '\n\nTUTORIAL COMPLETE: Queue triage and safe automation are optional next stops. Press Esc for the daily report.' : ''), [{ label: 'Back to office', action: () => this.closePanel() }]); } else this.openWiki(); } }, { label: 'Back to assistant', action: () => this.openRovo() }], 'ROVOLUTION / SOURCE TRAIL') },
      { label: 'Use answer without checking', tone: 'bad', action: () => { campaign.quality = Math.max(0, campaign.quality - 8); campaign.processDebt += 8; this.openPanel('PLAUSIBLE, UNSUPPORTED', 'The delivery location assumption was invented. The test form now passes for the wrong office. Verify against the source before assigning risky work.', [{ label: 'Check the source', tone: 'good', action: () => this.openWiki() }, { label: 'Close', action: () => this.closePanel() }]); } },
      { label: 'Close assistant', action: () => this.closePanel() },
    ], 'ROVOLUTION / AI ASSISTANT');
  }

  private openPrinter(): void {
    this.openPanel('PRINTER CORNER', 'A fresh printout says: “Please complete the mandatory mandatory-field exception form.” Someone has underlined the second mandatory.', [{ label: 'Recycle it. Keep moving.', action: () => this.closePanel() }, { label: 'Open the workflow puzzle', tone: 'good', action: () => this.openWorkflow() }], 'OFFICE / 10:17 AM');
  }

  private openPause(): void {
    this.openPanel('PAUSED / A MOMENT OF CALM', 'The build is not on fire. The queue is merely smouldering.', [
      { label: 'Resume work', tone: 'good', action: () => this.closePanel() },
      { label: 'Display options', action: () => { this.closePanel(); this.scene.launch('OptionsScene', { returnTo: 'OfficeScene' }); this.scene.pause(); } },
      { label: 'End the workday / file report', action: () => this.endDay() },
      { label: 'Return to title', action: () => { this.closePanel(); this.scene.start('MainMenuScene'); } },
    ], 'ESC / PAUSE');
  }

  private endDay(): void {
    if (this.lastReport) return;
    this.lastReport = true; campaign.progressDay(); campaign.reportShown = true;
    const shipped = campaign.delivery >= 70 && campaign.docsVerified && campaign.workflowFixed;
    const ending = shipped ? 'PORTAL SHIPPED. It has a form, a workflow and a current guide. The request queue is still asking for a meeting.' : campaign.delivery >= 45 ? 'SOFT LAUNCH. The button exists. Half the department has found it, and one person found the old guide first.' : 'DASHBOARD DELIVERY: ON TRACK. Employees still cannot request a laptop, but the project has three green status fields.';
    const body = `${ending}\n\nDELIVERY  ${campaign.delivery}%     QUALITY  ${campaign.quality}%\nMORALE    ${campaign.morale}%     PROCESS DEBT  ${campaign.processDebt}%\n\n${campaign.delegated.size} teammate(s) got assigned work. A new process poster is being designed. It has a steering committee.`;
    this.openPanel('END OF DAY / DAILY REPORT', body, [
      { label: 'DAY 1 COMPLETE — BACK TO TITLE', tone: 'good', action: () => this.scene.start('MainMenuScene') },
      { label: 'Review the office', action: () => { this.closePanel(); this.lastReport = false; } },
    ], 'FRIDAY IS NOT TODAY / YET');
  }
}
