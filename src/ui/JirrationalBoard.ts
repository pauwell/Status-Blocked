import Phaser from 'phaser';
import type { GameplaySimulation, WorkItem, WorkStatus } from '../systems/GameplaySimulation';
import { nextStep } from '../systems/Guidance';
import { audioManager } from '../systems/AudioManager';

interface BoardActions {
  close: () => void;
  workflow: () => void;
  openIssue: (item: WorkItem) => void;
  mapStatus: (status: WorkStatus) => void;
}

/** A fictional issue tracker: compact columns, issue cards and a readable issue inspector. */
export class JirrationalBoard {
  private readonly root: Phaser.GameObjects.Container;
  private readonly content: Phaser.GameObjects.Container;
  private readonly visibleItems: WorkItem[];
  private readonly rowPage = new Map<number, number>();
  private selected = 0;
  private detail = false;
  private destroyed = false;
  private readonly columns: Array<{ name: string; statuses: WorkStatus[] }> = [
    { name: 'BACKLOG', statuses: ['Backlog', 'Needs Information', 'Blocked'] },
    { name: 'READY', statuses: ['Ready', 'Reopened'] },
    { name: 'IN PROGRESS', statuses: ['In Progress'] },
    { name: 'REVIEW / DONE', statuses: ['Review', 'Done', 'Cancelled'] },
  ];

  constructor(private readonly scene: Phaser.Scene, private readonly game: GameplaySimulation, private readonly actions: BoardActions) {
    this.visibleItems = game.boardItems().visible;
    this.root = scene.add.container(0, 0).setDepth(2500);
    this.content = scene.add.container(0, 0);
    scene.input.setDefaultCursor('default');
    audioManager.start();
    audioManager.playSfx('panelOpen');
    const backdrop = scene.add.rectangle(192, 108, 384, 216, 0x121b1b, 0.96).setInteractive({ useHandCursor: true });
    const shell = scene.add.rectangle(192, 108, 374, 206, 0xf2f3ef).setStrokeStyle(1, 0x637b70);
    backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const bounds = shell.getBounds();
      if (pointer.worldX < bounds.left || pointer.worldX > bounds.right || pointer.worldY < bounds.top || pointer.worldY > bounds.bottom) this.actions.close();
    });
    const bar = scene.add.rectangle(192, 16, 372, 21, 0x284f48);
    const icon = scene.add.image(16, 16, 'ui-icons', 0);
    const brand = this.text(24, 10, 'JIRRATIONAL', 9, '#fffaf0', true);
    const space = this.text(112, 11, 'SPACeZ  /  LAPTOP PORTAL', 7, '#cddfd2');
    const close = this.text(361, 9, '×', 12, '#fffaf0', true).setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => this.actions.close());
    this.root.add([backdrop, shell, bar, icon, brand, space, this.content, close]);
    this.render();
  }

  handleKey(event: KeyboardEvent): boolean {
    if (event.repeat) return false;
    if (event.key.toLowerCase() === 'f') { this.actions.workflow(); return true; }
    if (event.key === 'Escape' || event.key.toLowerCase() === 'b') {
      if (this.detail) { this.detail = false; this.render(); } else this.actions.close();
      return true;
    }
    if (this.detail) {
      if (event.key === 'Enter' || event.code === 'Space') { const item = this.visibleItems[this.selected]; if (item) this.actions.openIssue(item); return true; }
      return false;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key.toLowerCase() === 'd' || event.key.toLowerCase() === 's') { this.select(this.selected + 1); return true; }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key.toLowerCase() === 'a' || event.key.toLowerCase() === 'w') { this.select(this.selected - 1); return true; }
    if (event.key === 'Enter' || event.code === 'Space') { if (this.visibleItems[this.selected]) { this.detail = true; this.render(); } return true; }
    return false;
  }

  destroy(): void { if (!this.destroyed) { this.destroyed = true; this.root.destroy(true); } }

  private select(index: number): void {
    if (!this.visibleItems.length) return;
    this.selected = (index + this.visibleItems.length) % this.visibleItems.length;
    audioManager.playSfx('uiClick');
    const item = this.visibleItems[this.selected];
    const col = this.columns.findIndex((column) => column.statuses.includes(item.status));
    const entries = this.itemsForColumn(col);
    const position = entries.indexOf(item);
    if (col >= 0 && position >= 0) this.rowPage.set(col, Math.floor(position / 3));
    this.render();
  }

  private render(): void {
    this.content.removeAll(true);
    this.rect(38, 113, 62, 172, 0xe4e9e3);
    this.addText(11, 34, 'PROJECT', 6, '#526b5c', true);
    this.addText(11, 46, 'Laptop portal', 7, '#233e34', true);
    this.rect(38, 65, 56, 13, 0xc6d8cb);
    this.addText(14, 61, '▸  Board', 7, '#204438', true);
    this.button(13, 79, 49, 12, 'F  Workflow', () => this.actions.workflow(), 0xd3ddd3, '#25483b');
    this.addText(11, 101, `DAY ${this.game.day} / 5`, 7, '#526b5c', true);
    this.addText(11, 111, this.game.clockLabel, 7, '#526b5c');
    this.addText(11, 177, 'B / ESC', 6, '#526b5c');
    this.addText(11, 186, 'close board', 6, '#526b5c');
    if (this.detail) this.renderDetail(); else this.renderBoard();
  }

  private renderBoard(): void {
    const guidance = nextStep(this.game);
    this.addText(78, 32, 'LAPTOP PORTAL  /  DELIVERY BOARD', 9, '#20362d', true);
    this.addText(78, 46, `NEXT: ${guidance.objective}`, 7, '#97552e', true);
    const colWidth = 72;
    this.columns.forEach((column, columnIndex) => {
      const x = 78 + columnIndex * colWidth;
      const items = this.itemsForColumn(columnIndex);
      const pages = Math.max(1, Math.ceil(items.length / 3));
      const page = Math.min(this.rowPage.get(columnIndex) ?? 0, pages - 1);
      this.rect(x + 33, 63, 66, 14, 0xdfe6df);
      this.addText(x + 3, 59, `${column.name}  ${items.length}`, 6, '#405a4b', true);
      const entries = items.slice(page * 3, page * 3 + 3);
      entries.forEach((item, index) => this.renderCard(item, x, 73 + index * 36));
      if (!items.length) this.addText(x + 4, 77, 'No work', 6, '#75877b');
      if (pages > 1) {
        this.button(x + 5, 182, 56, 11, `${page + 1}/${pages}  MORE ▸`, () => { this.rowPage.set(columnIndex, (page + 1) % pages); this.render(); }, 0xd2dfd3, '#244739');
      }
    });
    const hidden = this.game.boardItems().hiddenByStatus;
    if (hidden.length) this.button(78, 195, 180, 11, `${hidden.length} HIDDEN: MAP ${hidden[0].status.toUpperCase()}`, () => this.actions.mapStatus(hidden[0].status), 0xf2d6c6, '#783e31');
    else this.addText(78, 197, 'SELECT A CARD  ·  ENTER OPEN  ·  ESC CLOSE', 6, '#526b5c');
  }

  private renderCard(item: WorkItem, x: number, y: number): void {
    const index = this.visibleItems.indexOf(item);
    const selected = index === this.selected;
    const box = this.scene.add.rectangle(x + 33, y + 15, 66, 30, 0xffffff).setStrokeStyle(selected ? 2 : 1, selected ? 0xb8764e : 0xbcc9bc).setInteractive({ useHandCursor: true });
    const blocker = item.blockers.find((entry) => entry.hard);
    const title = item.title.length > 23 ? `${item.title.slice(0, 21)}…` : item.title;
    this.content.add(box);
    this.addText(x + 3, y + 2, item.id, 6, '#2b6953', true);
    this.addText(x + 3, y + 10, title, 5.7, '#20362d');
    this.addText(x + 3, y + 21, blocker ? '● BLOCKED' : item.assignee ? item.assignee.toUpperCase() : 'UNASSIGNED', 5.5, blocker ? '#a64c38' : '#607368', true);
    box.on('pointerover', () => { this.selected = index; box.setStrokeStyle(2, 0xb8764e); });
    box.on('pointerout', () => box.setStrokeStyle(index === this.selected ? 2 : 1, index === this.selected ? 0xb8764e : 0xbcc9bc));
    box.on('pointerdown', () => { this.selected = index; this.detail = true; this.render(); });
  }

  private renderDetail(): void {
    const item = this.visibleItems[this.selected];
    if (!item) { this.detail = false; this.render(); return; }
    this.button(78, 31, 44, 12, '‹ BOARD', () => { this.detail = false; this.render(); }, 0xd2dfd3, '#244739');
    this.addText(78, 48, `${item.id}  /  ${item.type.toUpperCase()}`, 7, '#587063', true);
    this.addText(78, 60, item.title, 11, '#20362d', true);
    this.rect(222, 81, 286, 15, 0xe2e9df);
    this.addText(82, 77, `${item.status.toUpperCase()}    ·    OWNER: ${(item.assignee ?? 'unassigned').toUpperCase()}    ·    ${item.remaining.toFixed(1)} / ${item.estimate} EST. HOURS`, 7, '#244739', true);
    const dependency = item.dependencies.filter((id) => this.game.workItems.get(id)?.status !== 'Done');
    const reasons = [...dependency.map((id) => `Waiting for ${id}`), ...item.blockers.filter((entry) => entry.hard).map((entry) => entry.message)];
    this.addText(78, 94, reasons.length ? 'WHY IT IS BLOCKED' : 'NEXT STEP', 7, reasons.length ? '#a64c38' : '#296447', true);
    const text = this.scene.add.text(78, 106, reasons.length ? reasons.slice(0, 2).join('\n') : (item.status === 'Review' ? 'Review acceptance evidence before marking this work done.' : item.assignee ? 'Talk to the owner to start or review this item.' : 'Assign this work to a teammate with the right skills.'), {
      fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '7px', color: '#33443a', wordWrap: { width: 276 }, maxLines: 3, resolution: 4,
    });
    this.content.add(text);
    const docs = item.linkedDocuments.length ? item.linkedDocuments.join(', ') : 'none';
    this.addText(78, 150, `DEPENDENCIES: ${item.dependencies.join(', ') || 'none'}  ·  SOURCES: ${docs}`, 6, '#526b5c');
    this.button(78, 167, 130, 16, this.actionLabel(item), () => this.actions.openIssue(item), 0x456b56, '#fffaf0');
    this.button(214, 167, 75, 16, 'WORKFLOW', () => this.actions.workflow(), 0xd2dfd3, '#244739');
    this.addText(78, 192, 'ENTER  OPEN NEXT STEP    ·    ESC  BACK', 6, '#526b5c');
  }

  private actionLabel(item: WorkItem): string {
    if (item.dependencies.includes('LP-1') && this.game.workItems.get('LP-1')?.status !== 'Done') return 'OPEN REQUIREMENTS GUIDE';
    if (item.id === 'LP-1') return 'OPEN SOURCE GUIDE';
    if (item.id === 'LP-2' && item.blockers.some((blocker) => blocker.code === 'permission')) return 'FIX START PERMISSION';
    if (item.id === 'LP-2') return 'TALK TO JULES';
    if (item.id === 'LP-3' && !item.linkedDocuments.includes('DOC-CURRENT')) return 'OPEN ROUTING GUIDE';
    if (item.id === 'LP-3' && !this.game.documents.get('DOC-CURRENT')?.readableBy.has('mina')) return 'GRANT MINA ACCESS';
    if (item.id === 'LP-3') return 'TALK TO MINA';
    if (item.id === 'LP-4') return 'OPEN WORKFLOW';
    if (item.id === 'LP-5') return 'TALK TO ASH';
    if (item.id === 'LP-6') return 'OPEN AUTOMATION';
    return 'VIEW NEXT STEP';
  }

  private itemsForColumn(index: number): WorkItem[] {
    return this.columns[index] ? this.visibleItems.filter((item) => this.columns[index].statuses.includes(item.status)) : [];
  }

  private text(x: number, y: number, value: string, size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, value, { fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', resolution: 4 });
  }
  private addText(x: number, y: number, value: string, size: number, color: string, bold = false): void { this.content.add(this.text(x, y, value, size, color, bold)); }
  private rect(x: number, y: number, w: number, h: number, color: number): void { this.content.add(this.scene.add.rectangle(x, y, w, h, color)); }
  private button(x: number, y: number, w: number, h: number, label: string, action: () => void, color: number, textColor: string): void {
    const box = this.scene.add.rectangle(x, y, w, h, color).setOrigin(0).setInteractive({ useHandCursor: true });
    const text = this.text(x + w / 2, y + h / 2, label, 6.5, textColor, true).setOrigin(0.5);
    box.on('pointerover', () => box.setAlpha(0.8)); box.on('pointerout', () => box.setAlpha(1)); box.on('pointerdown', () => { audioManager.playSfx('uiClick'); action(); });
    this.content.add([box, text]);
  }
}
