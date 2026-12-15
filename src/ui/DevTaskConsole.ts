import type { GameplaySimulation, WorkItem } from '../systems/GameplaySimulation';

/** Development-only, read-only view over the live simulation; never mutates campaign state. */
export class DevTaskConsole {
  private readonly root: HTMLDivElement;
  private readonly toggle: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly taskSelect: HTMLSelectElement;
  private readonly output: HTMLPreElement;
  private readonly interval: number;
  private lastText = '';

  constructor(private readonly campaign: GameplaySimulation, shell: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'dev-console';
    this.toggle = document.createElement('button');
    this.toggle.type = 'button';
    this.toggle.className = 'dev-console__toggle';
    this.toggle.textContent = 'DEV / TASK LOG';
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-controls', 'dev-task-panel');
    this.panel = document.createElement('section');
    this.panel.id = 'dev-task-panel';
    this.panel.className = 'dev-console__panel';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-label', 'Development task log');

    const header = document.createElement('div');
    header.className = 'dev-console__header';
    const title = document.createElement('strong');
    title.textContent = 'LIVE TASK LOG';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close task log');
    header.append(title, close);
    const label = document.createElement('label');
    label.textContent = 'Inspect task: ';
    this.taskSelect = document.createElement('select');
    this.taskSelect.setAttribute('aria-label', 'Select a task to inspect');
    const auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automatic: current active task';
    this.taskSelect.append(auto);
    for (const task of campaign.workItems.values()) {
      const option = document.createElement('option');
      option.value = task.id;
      option.textContent = `${task.id} — ${task.title}`;
      this.taskSelect.append(option);
    }
    label.append(this.taskSelect);
    this.output = document.createElement('pre');
    this.output.className = 'dev-console__output';
    this.output.setAttribute('aria-live', 'polite');
    this.panel.append(header, label, this.output);
    this.root.append(this.toggle, this.panel);
    shell.append(this.root);

    this.toggle.addEventListener('click', () => this.setOpen(this.panel.hidden));
    close.addEventListener('click', () => this.setOpen(false));
    this.taskSelect.addEventListener('change', () => this.refresh());
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape' && !this.panel.hidden) { event.preventDefault(); this.setOpen(false); }
    });
    this.interval = window.setInterval(() => { if (!this.panel.hidden) this.refresh(); }, 250);
    this.refresh();
  }

  destroy(): void {
    window.clearInterval(this.interval);
    this.root.remove();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) {
      this.panel.hidden = true;
      this.toggle.setAttribute('aria-expanded', 'false');
    }
  }

  private setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    if (open) this.refresh();
    else {
      const canvas = this.root.parentElement?.querySelector<HTMLCanvasElement>('canvas');
      if (canvas) { canvas.tabIndex = -1; canvas.focus({ preventScroll: true }); }
    }
  }

  private refresh(): void {
    const active = [...this.campaign.workItems.values()].filter((item) => item.status === 'In Progress');
    const chosen = this.taskSelect.value ? this.campaign.workItems.get(this.taskSelect.value) : active[0];
    const lines = [
      `DAY ${this.campaign.day} | ${this.campaign.phase} | TICK ${this.campaign.tick} | ${this.campaign.time} AP`,
      `ACTIVE: ${active.length ? active.map((item) => item.id).join(', ') : 'none'}`,
      '',
      ...(chosen ? this.describe(chosen) : ['No work item is currently In Progress.', 'Choose a task above to inspect its blockers and history.']),
    ];
    const text = lines.join('\n');
    if (text !== this.lastText) { this.output.textContent = text; this.lastText = text; }
  }

  private describe(item: WorkItem): string[] {
    const dependencies = item.dependencies.map((id) => `${id}: ${this.campaign.workItems.get(id)?.status ?? 'missing'}`);
    return [
      `${item.id} — ${item.title}`,
      `STATUS: ${item.status} | OWNER: ${item.assignee ?? 'unassigned'}`,
      `EFFORT: ${item.remaining.toFixed(2)} / ${item.estimate}`,
      `DEPENDENCIES: ${dependencies.join(', ') || 'none'}`,
      `BLOCKERS: ${item.blockers.length ? item.blockers.map((entry) => entry.message).join('; ') : 'none'}`,
      '',
      'RECENT TASK HISTORY',
      ...(item.history.slice(-8).length ? item.history.slice(-8).map((entry) => `> ${entry}`) : ['> No task history recorded.']),
    ];
  }
}
