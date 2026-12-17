import type { GameplaySimulation, WorkItem } from '../systems/GameplaySimulation';
import { nextStep } from '../systems/Guidance';
import { audioManager } from '../systems/AudioManager';

type QuestStep = { text: string; done: boolean; detail?: string };

/** A journal derived from the campaign, so objectives survive saves and reflect real progress. */
export class QuestLog {
  // Keep the journal as HTML for accessible controls and scrolling over the pixel-art canvas.
  private readonly root = document.createElement('div');
  private readonly controls = document.createElement('div');
  private readonly boardButton = document.createElement('button');
  private readonly portalButton = document.createElement('button');
  private readonly toggle = document.createElement('button');
  private readonly panel = document.createElement('section');
  private readonly content = document.createElement('div');
  private readonly interval: number;
  private lastContent = '';
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.panel.hidden) return;
    event.stopImmediatePropagation();
    if (event.key === 'Escape' || event.key.toLowerCase() === 'q') {
      event.preventDefault();
      this.setOpen(false);
    }
  };

  constructor(
    private readonly game: GameplaySimulation,
    shell: HTMLElement,
    private readonly onOpenChange: (open: boolean) => void,
    onBoardOpen: () => void,
    onPortalOpen: () => void,
  ) {
    this.root.className = 'quest-log';
    this.controls.className = 'quest-log__controls';
    this.boardButton.className = 'quest-log__control';
    this.boardButton.type = 'button';
    this.boardButton.textContent = 'B  BOARD';
    this.boardButton.setAttribute('aria-label', 'Open Jirrational board');
    this.boardButton.addEventListener('click', onBoardOpen);
    this.portalButton.className = 'quest-log__control';
    this.portalButton.type = 'button';
    this.portalButton.textContent = 'P  PORTAL';
    this.portalButton.title = 'Open work portal (P)';
    this.portalButton.setAttribute('aria-label', 'Open AtlaZian work portal');
    this.portalButton.addEventListener('click', onPortalOpen);
    this.toggle.className = 'quest-log__control quest-log__toggle';
    this.toggle.type = 'button';
    this.toggle.textContent = 'Q  QUESTS';
    this.toggle.title = 'Open quest log (Q)';
    this.toggle.setAttribute('aria-label', 'Open quest log');
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-controls', 'quest-log-panel');
    this.panel.id = 'quest-log-panel';
    this.panel.className = 'quest-log__panel';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-label', 'Quest log');
    const header = document.createElement('header');
    header.className = 'quest-log__header';
    const heading = document.createElement('div');
    const eyebrow = document.createElement('span');
    eyebrow.textContent = 'PROJECT JOURNAL';
    const title = document.createElement('h2');
    title.textContent = 'Quest log';
    heading.append(eyebrow, title);
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'quest-log__close'; close.textContent = '×';
    close.setAttribute('aria-label', 'Close quest log');
    close.addEventListener('click', () => this.setOpen(false));
    header.append(heading, close);
    this.content.className = 'quest-log__content';
    this.panel.append(header, this.content);
    this.controls.append(this.boardButton, this.portalButton, this.toggle);
    this.root.append(this.controls, this.panel);
    shell.append(this.root);
    this.toggle.addEventListener('click', () => this.setOpen(this.panel.hasAttribute('hidden')));
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    window.addEventListener('keydown', this.onKeyDown, true);
    this.interval = window.setInterval(() => { if (!this.panel.hidden) this.refresh(); }, 250);
  }

  destroy(): void {
    window.clearInterval(this.interval);
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.remove();
  }

  setVisible(visible: boolean): void {
    if (!visible && !this.panel.hidden) this.setOpen(false);
    this.root.hidden = !visible;
  }

  setOpen(open: boolean): void {
    if (this.root.hidden || this.panel.hidden === !open) return;
    audioManager.playSfx('pageTurn');
    this.panel.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.setAttribute('aria-label', open ? 'Close quest log' : 'Open quest log');
    this.onOpenChange(open);
    if (open) { this.refresh(); this.panel.querySelector<HTMLButtonElement>('.quest-log__close')?.focus(); }
    else { this.toggle.focus({ preventScroll: true }); }
  }

  private refresh(): void {
    // Rebuild only while open; all checklist completion is derived from the shared simulation.
    const game = this.game;
    const item = (id: string): WorkItem | undefined => game.workItems.get(id);
    const done = (id: string): boolean => item(id)?.status === 'Done';
    const lp1 = item('LP-1');
    const steps: QuestStep[] = [
      { text: 'Walk to Mina’s desk and ask for help', done: game.completedMilestones.has('asked-mina-for-help') },
      { text: 'Visit ConFlooence and find the current employee equipment guide', done: !!lp1?.linkedDocuments.includes('DOC-CURRENT'), detail: 'Open ConFlooence from P PORTAL or use the upper-right monitor; link the guide to LP-1.' },
      { text: 'Confirm the portal request fields', done: done('LP-1'), detail: 'In the current guide, confirm the employee requirements.' },
      { text: 'Go to the board and fix the workflow', done: game.workflowFixed, detail: 'Open Jirrational from P PORTAL or B BOARD; clone the shared workflow, allow developers to start work and remove the redundant field.' },
      { text: 'Talk to Jules and start the request form', done: !!item('LP-2')?.assignee && ['In Progress', 'Review', 'Done'].includes(item('LP-2')!.status), detail: 'Assign LP-2 to Jules, then choose Start.' },
      { text: 'Give Mina the routing guide and start routing', done: !!item('LP-3')?.assignee && ['In Progress', 'Review', 'Done'].includes(item('LP-3')!.status), detail: 'In P PORTAL → ConFlooence, link the current guide to LP-3 and grant Mina access; talk to Mina to assign and start it.' },
      { text: 'Ask Ash to start the approval workflow', done: !!item('LP-4')?.assignee && ['In Progress', 'Review', 'Done'].includes(item('LP-4')!.status) },
      { text: 'Test and enable the confirmation automation', done: game.automationSafe, detail: 'Open AutoMAYhem from P PORTAL, add the guard, dry-run the rule and enable it.' },
      { text: 'Review and accept the form, routing and approval work', done: ['LP-2', 'LP-3', 'LP-4'].every(done), detail: 'Advance time, then speak to each owner to review their completed work.' },
      { text: 'Ask Ash to test the request lifecycle', done: done('LP-5'), detail: 'When the form, routing and approval are done, assign and start LP-5; review the test results.' },
      { text: 'Verify RovoLution’s answer against its source', done: game.rovoVerified, detail: 'Open RovoLution from P PORTAL after linking the current routing guide.' },
    ];
    const optional: QuestStep[] = [{ text: 'Visit HELP.ME Desk and link the duplicate incidents', done: game.requestsTriaged, detail: 'Preserve each requester and send an update.' }];
    const completed = steps.filter((step) => step.done).length;
    const next = nextStep(game);
    const renderSteps = (entries: QuestStep[]): string => entries.map((step) => `<li class="quest-log__step${step.done ? ' is-done' : ''}"><span class="quest-log__check" aria-hidden="true">${step.done ? '✓' : ''}</span><div><strong>${step.text}</strong>${!step.done && step.detail ? `<p>${step.detail}</p>` : ''}</div></li>`).join('');
    const html = `<div class="quest-log__meta">DAY ${game.day} / 5 <span>${game.clockLabel}</span></div><div class="quest-log__next"><small>YOUR NEXT MOVE</small><strong>${next.objective}</strong><p>${next.detail}</p></div><div class="quest-log__section"><h3>Launch the laptop portal <span>${completed}/${steps.length}</span></h3><p class="quest-log__intro">Follow the trail, unblock the team and get the portal ready.</p><ol>${renderSteps(steps)}</ol></div><div class="quest-log__section"><h3>Side quest</h3><ol>${renderSteps(optional)}</ol></div>`;
    if (html !== this.lastContent) { this.content.innerHTML = html; this.lastContent = html; }
  }
}