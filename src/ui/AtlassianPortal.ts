import type { DeveloperId, GameplaySimulation, KnowledgePage, ServiceRequest, WorkItem, WorkStatus } from '../systems/GameplaySimulation';
import { nextStep } from '../systems/Guidance';

export type PortalApp = 'home' | 'jira' | 'confluence' | 'service' | 'automation' | 'rovo' | 'people';

interface PortalActions {
  onOpenChange: (open: boolean) => void;
  talk: (person: DeveloperId) => void;
  openDayControls: () => void;
  persist: () => void;
}

const APPS: Array<{ id: PortalApp; name: string; subtitle: string; icon: string; color: string }> = [
  { id: 'home', name: 'AtlaZian home', subtitle: 'Your work, one place', icon: 'A', color: '#1868db' },
  { id: 'jira', name: 'Jirrational', subtitle: 'Projects and issues', icon: 'J', color: '#1868db' },
  { id: 'confluence', name: 'ConFlooence', subtitle: 'Knowledge and sources', icon: 'C', color: '#6554c0' },
  { id: 'service', name: 'HELP.ME Desk', subtitle: 'Requests and SLAs', icon: 'H', color: '#c9372c' },
  { id: 'automation', name: 'AutoMAYhem', subtitle: 'Rules and audit', icon: 'A', color: '#e56910' },
  { id: 'rovo', name: 'RovoLution', subtitle: 'Answers with sources', icon: 'R', color: '#6e5dc6' },
  { id: 'people', name: 'People', subtitle: 'Talk to your team', icon: 'P', color: '#1f845a' },
];

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
const titleCase = (value: string): string => value.replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusClass = (status: WorkStatus): string => status.toLowerCase().replace(/ /g, '-');

/** A compact, project-specific app hub; every mutation delegates to the canonical campaign simulation. */
export class AtlassianPortal {
  private readonly root = document.createElement('section');
  private app: PortalApp = 'home';
  private jiraMode: 'board' | 'issues' | 'workflow' = 'board';
  private selectedIssue = '';
  private selectedDocument = '';
  private search = '';
  private globalSearchOpen = false;
  private pickerOpen = false;
  private message = '';
  private lastDryRun?: ReturnType<GameplaySimulation['testConfirmationAutomation']>;
  private destroyed = false;

  private readonly onClick = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.classList.contains('portal-picker-backdrop')) {
      this.pickerOpen = false; this.render(); return;
    }
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;
    if (!target || !this.root.contains(target) || target.hasAttribute('disabled')) return;
    event.preventDefault();
    this.dispatch(target.dataset.action ?? '', target.dataset.id ?? '');
  };

  private readonly onInput = (event: Event): void => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.dataset.search !== undefined) {
      this.search = target.value;
      this.globalSearchOpen = target.dataset.search === 'global' && !!this.search.trim();
      const cursor = target.selectionStart ?? this.search.length;
      this.render();
      const input = this.root.querySelector<HTMLInputElement>(`[data-search="${target.dataset.search}"]`);
      input?.focus(); input?.setSelectionRange(cursor, cursor);
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.root.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (this.globalSearchOpen) {
        this.globalSearchOpen = false; this.search = ''; this.render();
        this.root.querySelector<HTMLInputElement>('[data-search="global"]')?.focus();
        return;
      }
      this.close();
    } else if (event.key === 'ArrowDown' && this.globalSearchOpen) {
      event.preventDefault(); event.stopImmediatePropagation();
      this.root.querySelector<HTMLButtonElement>('.portal-global-results [data-action]')?.focus();
    }
  };

  constructor(
    private readonly game: GameplaySimulation,
    shell: HTMLElement,
    private readonly actions: PortalActions,
  ) {
    this.root.className = 'atlassian-portal';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'AtlaZian work portal');
    this.root.tabIndex = -1;
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('input', this.onInput);
    window.addEventListener('keydown', this.onKeyDown, true);
    shell.append(this.root);
  }

  open(app?: PortalApp): void {
    if (this.destroyed) return;
    if (app) this.app = app;
    this.root.hidden = false;
    this.actions.onOpenChange(true);
    this.render();
    this.root.focus({ preventScroll: true });
    this.root.querySelector<HTMLButtonElement>('.portal-close')?.focus({ preventScroll: true });
  }

  openJiraWorkflow(): void {
    if (this.destroyed) return;
    this.app = 'jira';
    this.jiraMode = 'workflow';
    this.selectedIssue = '';
    this.open();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.pickerOpen = false;
    this.actions.onOpenChange(false);
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('input', this.onInput);
    this.root.remove();
  }

  private dispatch(action: string, id: string): void {
    if (action.startsWith('app:')) { this.app = action.slice(4) as PortalApp; this.jiraMode = 'board'; this.selectedIssue = ''; this.selectedDocument = ''; this.pickerOpen = false; this.globalSearchOpen = false; this.search = ''; this.message = ''; this.render(); return; }
    if (action.startsWith('issue:')) { this.search = ''; this.globalSearchOpen = false; this.selectedIssue = action.slice(6); this.app = 'jira'; this.render(); return; }
    if (action.startsWith('document:')) { this.search = ''; this.globalSearchOpen = false; this.selectedDocument = action.slice(9); this.app = 'confluence'; this.render(); return; }
    switch (action) {
      case 'close': this.close(); return;
      case 'picker': this.pickerOpen = !this.pickerOpen; this.globalSearchOpen = false; this.search = ''; this.render(); return;
      case 'toggle-search': this.root.querySelector<HTMLInputElement>('[data-search]')?.focus(); return;
      case 'day-controls': this.close(); this.actions.openDayControls(); return;
      case 'talk': this.close(); this.actions.talk(id as DeveloperId); return;
      case 'back-issues': this.selectedIssue = ''; this.jiraMode = 'board'; this.app = 'jira'; this.render(); return;
      case 'back-documents': this.selectedDocument = ''; this.app = 'confluence'; this.render(); return;
      case 'jira-board': this.jiraMode = 'board'; this.selectedIssue = ''; this.render(); return;
      case 'jira-issues': this.jiraMode = 'issues'; this.selectedIssue = ''; this.render(); return;
      case 'jira-workflow': this.app = 'jira'; this.jiraMode = 'workflow'; this.selectedIssue = ''; this.render(); return;
      case 'open-current': this.selectedDocument = 'DOC-CURRENT'; this.app = 'confluence'; this.globalSearchOpen = false; this.search = ''; this.render(); return;
      case 'requirements': this.confirmRequirements(); return;
      case 'clone-workflow': this.apply(this.game.isolateLaptopWorkflow(), 'Created a Laptop Project workflow copy. Payroll Operations remains on the shared original.'); return;
      case 'fix-permission': this.apply(this.game.fixDeveloperTransitionPermission(), 'Developer role can now start Ready work.'); return;
      case 'remove-field': this.apply(this.game.removeUnusedBusinessValueField(), 'Removed unused Business Value from the approval transition; approval remains required.'); return;
      case 'filler-field':
        if (this.game.approvalTransitionFields.has('businessValue')) {
          this.game.fillBusinessValueWithFiller(); this.message = 'Filler unblocked LP-4, but quality fell and process debt increased.';
          this.finishMutation();
        } else this.setMessage('The Business Value field is already removed.');
        return;
      case 'admin-workaround': this.apply(this.game.requestAdministratorWorkaround(), 'Project Administrator performed a one-off transition; process debt increased.'); return;
      case 'confirm-requirements': this.confirmRequirements(); return;
      case 'link-lp1': this.linkDocument('LP-1'); return;
      case 'link-lp3': this.linkDocument('LP-3'); return;
      case 'grant-mina': this.apply(this.game.grantDocumentAccess('DOC-CURRENT', 'mina'), 'Mina can now read the current employee equipment guide.'); return;
      case 'grant-access': this.apply(this.game.grantDocumentAccess('DOC-CURRENT', id as DeveloperId), `${titleCase(id)} can now read the current employee equipment guide.`); return;
      case 'supersede-old': this.apply(this.game.markDocumentSuperseded('DOC-OLD'), 'Marked the old 2022 page as superseded; its history remains searchable.'); return;
      case 'triage': this.apply(this.game.triageDuplicateRequests('HD-421'), 'Linked matching outage reports under HD-421 and sent requester updates.'); return;
      case 'close-request': this.apply(this.game.closeRequestWithoutResolution(id), `${id} was closed without resolution. This reduced quality and morale.`); return;
      case 'link-request': this.apply(this.game.linkRequestToWorkItem(id, 'LP-3'), `Linked ${id} to LP-3 for resolution tracking.`); return;
      case 'resolve-request': this.apply(this.game.resolveServiceRequest(id), `Resolved ${id} after its linked work was completed.`); return;
      case 'toggle-guard': this.toggleAutomationGuard(); return;
      case 'dry-run': this.lastDryRun = this.game.testConfirmationAutomation(['HD-421', 'HD-422', 'HD-423']); this.message = `${this.lastDryRun.checked} checked · ${this.lastDryRun.actions} action(s) · ${this.lastDryRun.noAction} no action · ${this.lastDryRun.loops} loop(s). Live requests were not changed.`; this.finishMutation(); return;
      case 'enable-automation': this.apply(this.game.enableConfirmationAutomation(), this.game.automationSafe ? 'Safe confirmation rule enabled after a successful dry-run.' : 'Rule enabled with loop monitoring; quality and process debt reflect the unsafe test.'); return;
      case 'verify-rovo': {
        const result = this.game.rovoAnswer('lead');
        this.apply(this.game.verifyRovoClaim('lead', result.sourceIds), 'Source trail verified against DOC-CURRENT. Confidence is not evidence.'); return;
      }
      case 'accept-rovo': this.game.acceptUnverifiedRovoSuggestion(); this.message = 'Accepted the unsupported default-office assumption. Quality fell and process debt rose; you can recover by verifying the source.'; this.finishMutation(); return;
      case 'map-status': this.apply(this.game.setBoardStatusMapped(id as WorkStatus, true), `Mapped ${id} to a visible board column. Ticket status was not changed.`); return;
      default: return;
    }
  }

  private apply(result: { ok: boolean; reason?: string }, success: string): void {
    this.message = result.ok ? success : result.reason ?? 'No change was made.';
    if (result.ok) this.actions.persist();
    this.render();
  }

  private finishMutation(): void { this.actions.persist(); this.render(); }
  private setMessage(message: string): void { this.message = message; this.render(); }

  private confirmRequirements(): void {
    const result = this.game.resolveRequirements(['employee', 'department', 'laptop type', 'business justification']);
    this.apply(result, 'LP-1 accepted the four required fields. The current guide remains linked as provenance.');
  }

  private linkDocument(itemId: 'LP-1' | 'LP-3'): void {
    this.apply(this.game.linkAuthoritativeDocument('DOC-CURRENT', itemId, 'lead'), `DOC-CURRENT linked to ${itemId} after audience, ownership and access checks.`);
  }

  private toggleAutomationGuard(): void {
    const wasEnabled = this.game.automationGuard;
    this.game.configureAutomationGuard(!wasEnabled);
    if (this.game.automationGuard !== wasEnabled) {
      this.message = this.game.automationGuard ? 'Added the awaiting-status guard. Run a fresh dry-run before enabling.' : 'Removed the guard. The starter rule can retrigger itself.';
      this.finishMutation();
    } else this.setMessage('The guard was not changed. Check whether 15 minutes remain today.');
  }

  private render(): void {
    const app = APPS.find((entry) => entry.id === this.app) ?? APPS[0];
    this.root.innerHTML = `<div class="portal-window">
      <header class="portal-topbar">
        <button class="portal-appswitch" data-action="picker" aria-label="Choose an app" aria-expanded="${this.pickerOpen}"><span class="portal-brand-mark">A</span><span class="portal-brand-name">AtlaZian</span><span class="portal-switch-chevron">▾</span></button>
        <button class="portal-current-app" data-action="app:${app.id}"><span class="portal-app-mark" style="--app-color:${app.color}">${app.icon}</span>${escapeHtml(app.name)}</button>
        <label class="portal-search"><span aria-hidden="true">⌕</span><input data-search="global" type="search" value="${escapeHtml(this.globalSearchOpen ? this.search : '')}" placeholder="Search issues, pages, people…" aria-label="Search portal" aria-expanded="${this.globalSearchOpen}"></label>
        <div class="portal-top-actions"><span class="portal-clock">DAY ${this.game.day}/5 · ${escapeHtml(this.game.clockLabel)}</span><button data-action="day-controls" class="portal-day-button">Day controls</button><button data-action="close" class="portal-close" aria-label="Close portal">×</button></div>
        ${this.globalSearchOpen ? this.renderGlobalSearch() : ''}
      </header>
      ${this.pickerOpen ? this.renderAppPicker() : ''}
      <div class="portal-body"><nav class="portal-sidebar" aria-label="Portal applications">
        <div class="portal-sidebar-label">WORKSPACE</div>
        <button class="portal-project-switch"><span class="portal-project-avatar">LP</span><span><b>Laptop Portal</b><small>Delivery project</small></span><span class="portal-chevron">⌄</span></button>
        <div class="portal-sidebar-label portal-apps-label">YOUR APPS</div>
        ${APPS.map((entry) => `<button class="portal-nav ${entry.id === this.app ? 'is-active' : ''}" data-action="app:${entry.id}" aria-current="${entry.id === this.app ? 'page' : 'false'}"><span class="portal-nav-icon" style="--app-color:${entry.color}">${entry.icon}</span>${escapeHtml(entry.name)}${entry.id === 'jira' ? `<span class="portal-nav-count">${this.game.workItems.size}</span>` : ''}</button>`).join('')}
        <div class="portal-sidebar-spacer"></div>
        <div class="portal-sidebar-footer"><span class="portal-avatar">PL</span><span><b>Project Lead</b><small>Local campaign</small></span></div>
      </nav><main class="portal-main" id="portal-main">${this.renderApp()}</main></div>
      <div class="portal-live" role="status" aria-live="polite">${escapeHtml(this.message)}</div>
      <footer class="portal-footer"><span>STATUS: BLOCKED · Laptop Portal</span><span>Project data is saved locally · Esc to close portal</span></footer>
    </div>`;
    if (!this.root.hidden) this.root.querySelector<HTMLButtonElement>('.portal-close')?.setAttribute('tabindex', '0');
  }

  private renderAppPicker(): string {
    return `<div class="portal-picker-backdrop"><section class="portal-picker" aria-label="App switcher"><div class="portal-picker-head"><div><small>ATLAZIAN WORKSPACE</small><h2>Switch to</h2></div><button data-action="picker" aria-label="Close app switcher">×</button></div><div class="portal-picker-grid">${APPS.map((entry) => `<button data-action="app:${entry.id}" class="portal-picker-app"><span class="portal-app-mark" style="--app-color:${entry.color}">${entry.icon}</span><b>${escapeHtml(entry.name)}</b><small>${escapeHtml(entry.subtitle)}</small></button>`).join('')}</div><p>Project-specific tools · local campaign data</p></section></div>`;
  }

  private renderGlobalSearch(): string {
    const query = this.search.trim().toLowerCase();
    const issues = [...this.game.workItems.values()].filter((item) => `${item.id} ${item.title} ${item.status} ${item.assignee ?? ''} ${item.blockers.map((entry) => entry.message).join(' ')}`.toLowerCase().includes(query)).slice(0, 4);
    const documents = [...this.game.documents.values()].filter((page) => `${page.id} ${page.title} ${page.owner} ${page.claims.join(' ')}`.toLowerCase().includes(query)).slice(0, 3);
    const people = (['mina', 'jules', 'ash'] as DeveloperId[]).filter((person) => `${person} ${[...this.game.developers.get(person)?.assigned ?? []].join(' ')}`.toLowerCase().includes(query));
    const rows = [
      ...issues.map((item) => `<button data-action="issue:${item.id}"><span class="portal-global-result-icon">J</span><span><b>${item.id} · ${escapeHtml(item.title)}</b><small>Jirrational issue · ${escapeHtml(item.status)}</small></span><span class="portal-global-shortcut">Issue</span></button>`),
      ...documents.map((page) => `<button data-action="document:${page.id}"><span class="portal-global-result-icon portal-global-confluence">C</span><span><b>${escapeHtml(page.title)}</b><small>${page.id} · ${escapeHtml(page.owner)} · ${escapeHtml(page.audience)}</small></span><span class="portal-global-shortcut">Page</span></button>`),
      ...people.map((person) => `<button data-action="talk" data-id="${person}"><span class="portal-avatar portal-avatar-${person}">${person[0].toUpperCase()}</span><span><b>${titleCase(person)}</b><small>Teammate · open conversation</small></span><span class="portal-global-shortcut">Person</span></button>`),
    ];
    return `<section class="portal-global-results" aria-label="Search results">${rows.length ? rows.join('') : '<div class="portal-global-empty">No matching issues, pages or people.</div>'}<small class="portal-global-hint">Type to search · ↓ then Enter to open · Esc to clear</small></section>`;
  }

  private renderApp(): string {
    switch (this.app) {
      case 'jira': return this.renderJira();
      case 'confluence': return this.renderConfluence();
      case 'service': return this.renderServiceDesk();
      case 'automation': return this.renderAutomation();
      case 'rovo': return this.renderRovo();
      case 'people': return this.renderPeople();
      default: return this.renderHome();
    }
  }

  private pageHeading(eyebrow: string, title: string, description: string, action?: string): string {
    return `<div class="portal-page-heading"><div><div class="portal-eyebrow">${escapeHtml(eyebrow)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>${action ?? ''}</div>`;
  }

  private renderHome(): string {
    const guidance = nextStep(this.game);
    const openItems = [...this.game.workItems.values()].filter((item) => item.status !== 'Done' && item.status !== 'Cancelled');
    const completed = [...this.game.workItems.values()].filter((item) => item.status === 'Done').length;
    const openRequests = [...this.game.requests.values()].filter((request) => request.status === 'Open').length;
    const humanTarget = guidance.target === 'mina' || guidance.target === 'jules' || guidance.target === 'ash' ? guidance.target : undefined;
    const appTarget: PortalApp = guidance.target === 'wiki' ? 'confluence' : guidance.target === 'automation' ? 'automation' : guidance.target === 'rovo' ? 'rovo' : guidance.target === 'pause' ? 'home' : guidance.target === 'desk' ? 'service' : 'jira';
    const primaryAction = humanTarget ? `data-action="talk" data-id="${humanTarget}"` : guidance.target === 'pause' ? 'data-action="day-controls"' : `data-action="app:${appTarget}"`;
    const primaryLabel = humanTarget ? `Talk to ${titleCase(humanTarget)}` : guidance.target === 'pause' ? 'Open day controls' : `Open ${APPS.find((entry) => entry.id === appTarget)?.name ?? 'Jirrational'}`;
    const appCards = APPS.filter((entry) => entry.id !== 'home').map((entry) => `<button class="portal-home-app" data-action="app:${entry.id}"><span class="portal-app-mark" style="--app-color:${entry.color}">${entry.icon}</span><span><b>${escapeHtml(entry.name)}</b><small>${escapeHtml(entry.subtitle)}</small></span><span class="portal-arrow">↗</span></button>`).join('');
    return `${this.pageHeading('YOUR WORKSPACE', `Good ${this.greeting()}, Project Lead`, 'A single front door for the laptop portal project. Most work is here; the people are still people.')}
      <section class="portal-next-card"><div><span class="portal-eyebrow">SUGGESTED NEXT STEP</span><h2>${escapeHtml(guidance.objective)}</h2><p>${escapeHtml(guidance.detail)}</p></div><button ${primaryAction} class="portal-primary">${escapeHtml(primaryLabel)} <span>→</span></button></section>
      <div class="portal-metric-grid"><div class="portal-metric"><small>WORK ITEMS DONE</small><strong>${completed}<span> / 6</span></strong></div><div class="portal-metric"><small>DELIVERY</small><strong>${this.game.delivery}<span> / 100</span></strong></div><div class="portal-metric"><small>QUALITY · MORALE</small><strong>${this.game.quality}<span> · </span>${this.game.morale}</strong></div><div class="portal-metric"><small>OPEN SERVICE REQUESTS</small><strong>${openRequests}</strong></div></div>
      <div class="portal-home-grid"><section class="portal-card"><div class="portal-card-heading"><div><span class="portal-eyebrow">LAPTOP PORTAL</span><h2>Issues to unblock</h2></div><button class="portal-text-button" data-action="app:jira">View all →</button></div><div class="portal-mini-issues">${openItems.slice(0, 5).map((item) => `<button class="portal-mini-issue" data-action="issue:${item.id}"><span class="portal-issue-key">${item.id}</span><span class="portal-mini-title">${escapeHtml(item.title)}</span><span class="portal-status status-${statusClass(item.status)}">${escapeHtml(item.status)}</span></button>`).join('')}</div></section><section class="portal-card"><div class="portal-card-heading"><div><span class="portal-eyebrow">APP SWITCHER</span><h2>Project tools</h2></div><button class="portal-icon-button" data-action="picker" aria-label="Open app switcher">⠿</button></div><div class="portal-app-shortcuts">${appCards}</div></section></div>
      <section class="portal-team-strip"><div><span class="portal-eyebrow">THE HUMAN PART</span><b>Need a teammate?</b><small>Assignment, implementation and review still happen through a conversation.</small></div>${(['mina', 'jules', 'ash'] as DeveloperId[]).map((person) => `<button class="portal-person-chip" data-action="talk" data-id="${person}"><span class="portal-avatar portal-avatar-${person}">${person[0].toUpperCase()}</span><span>${titleCase(person)}</span><span aria-hidden="true">↗</span></button>`).join('')}</section>`;
  }

  private greeting(): string {
    const hour = Number(this.game.clockLabel.split(':')[0]);
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  }

  private renderJira(): string {
    if (this.selectedIssue) return this.renderIssueDetail();
    if (this.jiraMode === 'workflow') return this.renderWorkflow();
    return this.jiraMode === 'issues' ? this.renderIssueList() : this.renderJiraBoard();
  }

  private renderJiraBoard(): string {
    const statuses: Array<{ name: string; statuses: WorkStatus[] }> = [
      { name: 'TO DO', statuses: ['Backlog', 'Needs Information', 'Blocked'] },
      { name: 'READY', statuses: ['Ready', 'Reopened'] },
      { name: 'IN PROGRESS', statuses: ['In Progress'] },
      { name: 'REVIEW / DONE', statuses: ['Review', 'Done', 'Cancelled'] },
    ];
    const query = this.search.trim().toLowerCase();
    const items = [...this.game.workItems.values()].filter((item) => !query || `${item.id} ${item.title} ${item.status} ${item.assignee ?? ''} ${item.blockers.map((blocker) => blocker.message).join(' ')}`.toLowerCase().includes(query));
    const hidden = this.game.boardItems().hiddenByStatus;
    return `${this.pageHeading('JIRRATIONAL / LAPTOP PORTAL', 'Project board', 'Six delivery issues · blockers, dependencies and acceptance evidence stay visible.', `<button class="portal-secondary" data-action="jira-workflow">⚙ Workflow settings</button>`)}
      <div class="portal-project-tabs"><button class="${this.jiraMode === 'board' ? 'is-active' : ''}" data-action="jira-board">Board</button><button class="${this.jiraMode === 'issues' ? 'is-active' : ''}" data-action="jira-issues">Issues <span>${this.game.workItems.size}</span></button><button data-action="jira-workflow">Workflow</button><button data-action="app:people">People</button></div>
      <div class="portal-board-toolbar"><div><strong>Laptop Portal</strong><span>·</span><span>Delivery project</span></div><label class="portal-filter"><span>⌕</span><input data-search type="search" value="${escapeHtml(this.search)}" placeholder="Filter issues"></label><span class="portal-board-count">${items.length} issues</span></div>
      <div class="portal-kanban">${statuses.map((column) => {
        const columnItems = items.filter((item) => column.statuses.includes(item.status));
        return `<section class="portal-kanban-column"><header><span class="portal-column-dot"></span><b>${column.name}</b><span class="portal-column-count">${columnItems.length}</span></header><div class="portal-kanban-cards">${columnItems.map((item) => this.renderIssueCard(item)).join('') || `<div class="portal-empty-column">No issues</div>`}</div></section>`;
      }).join('')}</div>
      ${hidden.length ? `<div class="portal-hidden-status"><span>Some statuses are hidden by board configuration:</span>${hidden.map((item) => `<button class="portal-status-map" data-action="map-status" data-id="${escapeHtml(item.status)}">Map ${escapeHtml(item.status)} · ${item.id}</button>`).join('')}</div>` : ''}`;
  }

  private renderIssueList(): string {
    const query = this.search.trim().toLowerCase();
    const items = [...this.game.workItems.values()].filter((item) => !query || `${item.id} ${item.title} ${item.status} ${item.assignee ?? ''} ${item.blockers.map((blocker) => blocker.message).join(' ')}`.toLowerCase().includes(query));
    return `${this.pageHeading('JIRRATIONAL / LAPTOP PORTAL', 'All issues', 'Searchable project register · every LP-1–LP-6 issue stays visible, including unmapped statuses.', `<button class="portal-secondary" data-action="jira-workflow">⚙ Workflow settings</button>`)}
      <div class="portal-project-tabs"><button data-action="jira-board">Board</button><button class="is-active" data-action="jira-issues">Issues <span>${this.game.workItems.size}</span></button><button data-action="jira-workflow">Workflow</button><button data-action="app:people">People</button></div>
      <div class="portal-list-table"><div class="portal-list-header"><span>KEY</span><span>SUMMARY</span><span>STATUS</span><span>ASSIGNEE</span><span>REMAINING</span></div>${items.map((item) => `<button class="portal-list-row" data-action="issue:${item.id}"><b>${item.id}</b><span>${escapeHtml(item.title)}${item.blockers.some((entry) => entry.hard) ? '<small class="portal-list-blocker">⚠ Has a blocker</small>' : ''}</span><span class="portal-status status-${statusClass(item.status)}">${escapeHtml(item.status)}</span><span>${escapeHtml(item.assignee ? titleCase(item.assignee) : 'Unassigned')}</span><span>${item.remaining.toFixed(1)}h / ${item.estimate}h</span></button>`).join('') || '<div class="portal-empty-state">No issues match this filter.</div>'}</div>`;
  }

  private renderIssueCard(item: WorkItem): string {
    const blocker = item.blockers.find((entry) => entry.hard);
    return `<button class="portal-issue-card" data-action="issue:${item.id}"><span class="portal-issue-card-top"><b>${item.id}</b><span class="portal-priority priority-${item.priority}">${item.priority === 3 ? '▲' : item.priority === 2 ? '◆' : '▽'}</span></span><strong>${escapeHtml(item.title)}</strong><span class="portal-issue-card-bottom"><span class="portal-status status-${statusClass(item.status)}">${escapeHtml(item.status)}</span><span>${escapeHtml(item.assignee ? titleCase(item.assignee) : 'Unassigned')}</span></span>${blocker ? `<span class="portal-blocker-line">⚠ ${escapeHtml(blocker.message)}</span>` : `<span class="portal-estimate-line">${item.remaining.toFixed(1)}h remaining · ${item.dependencies.length ? `Depends on ${item.dependencies.join(', ')}` : 'No dependencies'}</span>`}</button>`;
  }

  private renderIssueDetail(): string {
    const item = this.game.workItems.get(this.selectedIssue);
    if (!item) { this.selectedIssue = ''; return this.renderJiraBoard(); }
    const dependencies = item.dependencies.map((id) => this.game.workItems.get(id)).filter((entry): entry is WorkItem => !!entry);
    const blockerList = item.blockers.filter((entry) => entry.hard);
    const owner: DeveloperId | undefined = item.assignee && item.assignee !== 'lead' ? item.assignee : item.id === 'LP-2' ? 'jules' : item.id === 'LP-3' ? 'mina' : item.id === 'LP-4' || item.id === 'LP-5' || item.id === 'LP-6' ? 'ash' : undefined;
    const contextAction = item.id === 'LP-1' || item.id === 'LP-3' ? `<button class="portal-secondary" data-action="open-current">Open current guide</button>` : item.id === 'LP-6' ? `<button class="portal-secondary" data-action="app:automation">Open automation</button>` : `<button class="portal-secondary" data-action="jira-workflow">Workflow settings</button>`;
    const humanAction = owner ? `<button class="portal-primary" data-action="talk" data-id="${owner}">Talk to ${titleCase(owner)} <span>↗</span></button>` : '';
    return `${this.pageHeading('JIRRATIONAL / LAPTOP PORTAL', 'Issue details', 'Shared project record · actions respect workflow and acceptance rules.', `<button class="portal-secondary" data-action="back-issues">← Board</button>`)}
      <article class="portal-issue-detail"><div class="portal-issue-breadcrumb"><button data-action="back-issues">Laptop Portal</button><span>/</span><b>${item.id}</b><span class="portal-status status-${statusClass(item.status)}">${escapeHtml(item.status)}</span></div>
        <div class="portal-issue-title-row"><div><span class="portal-issue-type">${escapeHtml(item.type)} · Priority ${item.priority}</span><h2>${escapeHtml(item.title)}</h2><p>${item.remaining.toFixed(1)} of ${item.estimate} estimated hours remaining · ${item.assignee ? `Assigned to ${titleCase(item.assignee)}` : 'Unassigned'}</p></div>${humanAction}</div>
        <div class="portal-issue-actions">${contextAction}<button class="portal-secondary" data-action="app:confluence">Sources</button><button class="portal-secondary" data-action="app:people">Team</button></div>
        <div class="portal-detail-grid"><section class="portal-detail-card"><h3>Why this is blocked</h3>${blockerList.length ? `<ul class="portal-blocker-list">${blockerList.map((entry) => `<li><b>${escapeHtml(entry.code.replace(/-/g, ' '))}</b><span>${escapeHtml(entry.message)}</span></li>`).join('')}</ul>` : '<p class="portal-good-note">No hard blocker recorded.</p>'}<h3>Dependencies</h3>${dependencies.length ? `<ul class="portal-dependency-list">${dependencies.map((dependency) => `<li><button data-action="issue:${dependency.id}">${dependency.id}</button><span>${escapeHtml(dependency.title)}</span><span class="portal-status status-${statusClass(dependency.status)}">${escapeHtml(dependency.status)}</span></li>`).join('')}</ul>` : '<p class="portal-muted">No dependencies.</p>'}<h3>Linked sources</h3><div class="portal-source-chips">${item.linkedDocuments.length ? item.linkedDocuments.map((doc) => `<button data-action="document:${doc}">${doc} ↗</button>`).join('') : '<span class="portal-muted">No sources linked</span>'}</div></section>
        <section class="portal-detail-card"><h3>Acceptance criteria <span>${item.satisfiedCriteria.length}/${item.acceptanceCriteria.length}</span></h3><ul class="portal-criteria-list">${item.acceptanceCriteria.map((criterion) => `<li class="${item.satisfiedCriteria.includes(criterion) ? 'is-satisfied' : ''}"><span>${item.satisfiedCriteria.includes(criterion) ? '✓' : '○'}</span>${escapeHtml(criterion)}</li>`).join('')}</ul><h3>Activity</h3><ul class="portal-history">${item.history.slice(-3).reverse().map((entry) => `<li>${escapeHtml(entry)}</li>`).join('')}</ul></section></div>
        ${item.id === 'LP-2' || item.id === 'LP-4' ? `<section class="portal-inline-workflow"><h3>Workflow quick fix</h3><p>${this.game.workflowCopyIsolated ? 'Laptop Project copy' : `Shared with ${escapeHtml(this.game.sharedWorkflowImpact.join(', '))}`} · ${this.game.workflowFixed ? 'Workflow blockers are fixed.' : 'Review project scope before applying changes.'}</p><button class="portal-text-button" data-action="jira-workflow">Open workflow configuration →</button></section>` : ''}
      </article>`;
  }

  private renderWorkflow(): string {
    const transition = this.game.workflow.get('ready-to-progress');
    const hiddenStatuses = (['Blocked', 'Needs Information', 'Reopened', 'Cancelled'] as WorkStatus[]).filter((status) => !this.game.boardColumnStatuses.has(status));
    return `${this.pageHeading('JIRRATIONAL / PROJECT SETTINGS', 'Workflow and board', 'Change only the Laptop Project scheme unless you deliberately accept the shared impact.')}
      <div class="portal-project-tabs"><button data-action="jira-board">Board</button><button data-action="jira-issues">Issues <span>${this.game.workItems.size}</span></button><button class="is-active" data-action="jira-workflow">Workflow</button><button data-action="app:people">People</button></div>
      <div class="portal-settings-columns"><section class="portal-card"><span class="portal-eyebrow">WORKFLOW SCHEME</span><h2>${this.game.workflowCopyIsolated ? 'Laptop Project copy' : 'Shared workflow'}</h2><p>${this.game.workflowCopyIsolated ? 'Payroll Operations remains on the original.' : `Currently shared with ${escapeHtml(this.game.sharedWorkflowImpact.join(', '))}.`}</p><div class="portal-setting-row"><div><b>Ready → In Progress</b><small>Allowed roles: ${escapeHtml([...(transition?.roles ?? [])].join(', ') || 'none')}</small></div><span class="portal-setting-state ${transition?.roles.has('developer') ? 'is-good' : 'is-bad'}">${transition?.roles.has('developer') ? 'Developer enabled' : 'Admin only'}</span></div><div class="portal-setting-row"><div><b>LP-4 approval field</b><small>${this.game.approvalTransitionFields.has('businessValue') ? 'Business Value is still required on the transition.' : 'Redundant Business Value removed; approval is retained.'}</small></div><span class="portal-setting-state ${this.game.approvalTransitionFields.has('businessValue') ? 'is-bad' : 'is-good'}">${this.game.approvalTransitionFields.has('businessValue') ? 'Needs repair' : 'Clean'}</span></div>
      <div class="portal-workflow-actions">${!this.game.workflowCopyIsolated ? `<button class="portal-primary" data-action="clone-workflow">Clone for Laptop Project · 15 min</button>` : ''}${!transition?.roles.has('developer') ? `<button class="portal-secondary" data-action="fix-permission">Allow developers to start work · 15 min</button>` : ''}${this.game.approvalTransitionFields.has('businessValue') ? `<button class="portal-secondary" data-action="remove-field">Remove unused field · 15 min</button>` : ''}<details class="portal-advanced"><summary>Shortcuts and trade-offs</summary><p>These alternatives remain visible but have consequences.</p><button class="portal-danger-button" data-action="filler-field">Populate filler Business Value · 15 min</button><button class="portal-secondary" data-action="admin-workaround">Ask admin for one-off LP-2 transition · 15 min</button></details></div></section>
      <section class="portal-card"><span class="portal-eyebrow">BOARD COLUMNS</span><h2>Hidden statuses</h2><p>Mapping changes visibility only; it does not change issue status or workflow semantics. Each mapping takes 15 minutes.</p>${hiddenStatuses.length ? hiddenStatuses.map((status) => `<div class="portal-setting-row"><div><b>${escapeHtml(status)}</b><small>${[...this.game.workItems.values()].filter((item) => item.status === status).length} matching work items</small></div><button class="portal-small-button" data-action="map-status" data-id="${escapeHtml(status)}">Map</button></div>`).join('') : '<p class="portal-good-note">All canonical statuses are mapped to the board.</p>'}<h3>Preserved gates</h3><p class="portal-muted">Test plan, component, risk class and actual approval evidence remain in the project workflow.</p></section></div>`;
  }

  private renderConfluence(): string {
    const query = this.search.trim();
    const docs = query ? this.game.searchDocuments(query, 'lead') : [...this.game.documents.values()].sort((a, b) => Number(a.superseded) - Number(b.superseded) || b.updatedDay - a.updatedDay);
    const page = this.selectedDocument ? this.game.documents.get(this.selectedDocument) : undefined;
    if (page) return this.renderDocument(page, docs.length);
    return `${this.pageHeading('CONFLOOENCE / LAPTOP PORTAL SPACE', 'Knowledge and sources', 'Search by title or claim, then check owner, freshness, audience and access.', `<button class="portal-primary" data-action="open-current">Open employee equipment guide →</button>`)}
      <div class="portal-confluence-tools"><label class="portal-filter portal-filter-wide"><span>⌕</span><input data-search type="search" value="${escapeHtml(this.search)}" placeholder="Search employee laptop requests"></label><span>${docs.length} page${docs.length === 1 ? '' : 's'}</span></div>
      <div class="portal-doc-grid">${docs.length ? docs.map((doc) => this.renderDocumentCard(doc)).join('') : `<div class="portal-empty-state"><b>No matching pages</b><span>Try “employee equipment” or “laptop”.</span></div>`}</div>
      <div class="portal-source-warning"><b>Remember:</b> search ranking is not provenance. Contractor guidance and superseded pages cannot satisfy the employee routing requirement.</div>`;
  }

  private renderDocumentCard(doc: KnowledgePage): string {
    const freshness = doc.updatedDay === this.game.day ? 'Updated today' : doc.updatedDay < 0 ? `${Math.abs(doc.updatedDay)} days out of date` : `Updated day ${doc.updatedDay}`;
    const sourceState = doc.superseded ? '<span class="portal-tag tag-red">Superseded</span>' : doc.updatedDay < 0 ? '<span class="portal-tag tag-amber">Outdated · unverified</span>' : '<span class="portal-tag tag-blue">Active in space</span>';
    return `<button class="portal-doc-card" data-action="document:${doc.id}"><div class="portal-doc-icon">▤</div><div class="portal-doc-content"><span class="portal-doc-title">${escapeHtml(doc.title)}</span><span class="portal-doc-meta">${escapeHtml(doc.owner)} · ${escapeHtml(freshness)}</span><span class="portal-doc-tags"><span class="portal-tag ${doc.audience === 'employees' ? 'tag-green' : 'tag-purple'}">${escapeHtml(doc.audience)}</span>${sourceState}</span></div><span class="portal-doc-arrow">→</span></button>`;
  }

  private renderDocument(page: KnowledgePage, resultCount: number): string {
    const lp1Linked = this.game.workItems.get('LP-1')?.linkedDocuments.includes(page.id);
    const routingItem = this.game.workItems.get('LP-3');
    const lp3Linked = routingItem?.linkedDocuments.includes(page.id);
    const routingReader = routingItem?.assignee && routingItem.assignee !== 'lead' ? routingItem.assignee : 'mina';
    const pageIsCurrent = page.id === 'DOC-CURRENT' && !page.superseded && page.audience === 'employees';
    const freshness = page.updatedDay === this.game.day ? 'Updated today' : page.updatedDay < 0 ? `${Math.abs(page.updatedDay)} days out of date` : `Updated day ${page.updatedDay}`;
    const accessAction = !page.readableBy.has(routingReader)
      ? `<button class="portal-secondary portal-full-button" data-action="grant-access" data-id="${routingReader}">Grant ${titleCase(routingReader)} read access · 15 min</button>`
      : '';
    return `${this.pageHeading('CONFLOOENCE / PAGE', page.title, 'Source details and project links', `<button class="portal-secondary" data-action="back-documents">← Search results (${resultCount})</button>`)}
      <article class="portal-document"><div class="portal-document-title"><div class="portal-doc-icon portal-doc-icon-large">▤</div><div><div class="portal-eyebrow">EMPLOYEE EQUIPMENT SPACE</div><h2>${escapeHtml(page.title)}</h2><p>Owned by ${escapeHtml(page.owner)} · ${escapeHtml(freshness)}</p></div></div>
        <div class="portal-provenance-grid"><div><small>OWNER</small><b>${escapeHtml(page.owner)}</b></div><div><small>AUDIENCE</small><b>${escapeHtml(titleCase(page.audience))}</b></div><div><small>FRESHNESS</small><b>${escapeHtml(freshness)}</b></div><div><small>STATUS</small><b class="${page.superseded || page.updatedDay < 0 ? 'text-warning' : 'text-success'}">${page.superseded ? 'Superseded' : page.updatedDay < 0 ? 'Outdated · unverified' : 'Active page'}</b></div></div>
        <section class="portal-doc-claims"><h3>Page claims</h3><ul>${page.claims.map((claim) => `<li>${escapeHtml(claim)}</li>`).join('')}</ul><h3>Linked work</h3><div class="portal-source-chips">${page.linkedWorkItems.length ? page.linkedWorkItems.map((item) => `<button data-action="issue:${item}">${item} ↗</button>`).join('') : '<span class="portal-muted">No issues linked</span>'}</div><h3>Readable by</h3><div class="portal-reader-list">${[...page.readableBy].map((reader) => `<span class="portal-tag ${reader === 'mina' ? 'tag-green' : 'tag-neutral'}">${escapeHtml(titleCase(reader))}</span>`).join('')}</div></section>
        ${pageIsCurrent ? `<section class="portal-doc-actions"><h3>Link this authoritative source</h3><p>Valid for employee equipment requests. The system checks audience, supersession and assignee access before linking.</p><div class="portal-button-row"><button class="portal-primary" data-action="link-lp1" ${lp1Linked ? 'disabled' : ''}>${lp1Linked ? '✓ Linked to LP-1' : 'Link to LP-1 · 15 min'}</button><button class="portal-secondary" data-action="link-lp3" ${lp3Linked ? 'disabled' : ''}>${lp3Linked ? '✓ Linked to LP-3' : 'Link routing map to LP-3 · 15 min'}</button></div>${lp1Linked && !this.game.workItems.get('LP-1')?.satisfiedCriteria.includes('business justification') ? `<button class="portal-secondary portal-full-button" data-action="confirm-requirements">Confirm employee, department, laptop type and justification · 15 min</button>` : ''}${accessAction}</section>` : `<section class="portal-source-warning"><b>${page.superseded ? 'This page is marked superseded.' : page.audience !== 'employees' ? 'This page targets contractors.' : 'This page is outdated and has not been verified.'}</b> It cannot satisfy LP-1 or employee routing requirements.</section>`}
        ${page.id === 'DOC-OLD' && !page.superseded ? `<button class="portal-danger-button" data-action="supersede-old">Mark 2022 copy superseded · 15 min</button>` : ''}
      </article>`;
  }

  private renderServiceDesk(): string {
    const requests = [...this.game.requests.values()];
    const triaged = this.game.requestsTriaged;
    return `${this.pageHeading('HELP.ME DESK / SERVICE PROJECT', 'Request queue', 'Response and resolution are separate clocks. A status update is not a fix.')}
      <div class="portal-service-summary"><div><small>REQUESTS</small><b>${requests.length}</b></div><div><small>DUPLICATES LINKED</small><b>${triaged ? '2 / 2' : '0 / 2'}</b></div><div><small>OPEN</small><b>${requests.filter((request) => request.status === 'Open').length}</b></div><div><small>RESPONSE BREACHES</small><b class="${requests.some((request) => request.responseBreached) ? 'text-danger' : 'text-success'}">${requests.filter((request) => request.responseBreached).length}</b></div></div>
      ${!triaged ? `<section class="portal-callout"><div><b>Duplicate hardware reports</b><p>Link matching outages to parent HD-421, preserve requesters and send an update. This costs 15 minutes.</p></div><button class="portal-primary" data-action="triage">Link duplicates · 15 min</button></section>` : ''}
      <div class="portal-request-list">${requests.map((request) => this.renderRequest(request)).join('')}</div>`;
  }

  private renderRequest(request: ServiceRequest): string {
    const response = request.responded ? 'Responded' : request.responseBreached ? 'Breached' : `${request.responseTicksRemaining} tick(s) left`;
    const resolution = request.status === 'Resolved' ? 'Resolved' : request.resolutionBreached ? 'Breached' : `${request.resolutionTicksRemaining} tick(s) left`;
    const linked = request.linkedWorkItem ? this.game.workItems.get(request.linkedWorkItem) : undefined;
    return `<article class="portal-request-card"><div class="portal-request-head"><div><b>${request.id}</b><span class="portal-tag ${request.status === 'Open' ? 'tag-blue' : request.status === 'Resolved' ? 'tag-green' : 'tag-neutral'}">${request.status}</span><span class="portal-tag tag-neutral">${request.urgency === 3 ? 'Urgent' : request.urgency === 2 ? 'Normal' : 'Low'}</span></div><small>${escapeHtml(request.requester)} · hardware outage</small></div><p>${request.parentId ? `Duplicate of ${request.parentId}` : request.id === 'HD-421' ? 'Parent incident candidate' : 'Standalone request'} · ${linked ? `Linked to ${linked.id} (${linked.status})` : 'No underlying work linked'}</p><div class="portal-sla-row"><span><small>RESPONSE</small><b class="${request.responseBreached ? 'text-danger' : ''}">${escapeHtml(response)}</b></span><span><small>RESOLUTION</small><b class="${request.resolutionBreached ? 'text-danger' : ''}">${escapeHtml(resolution)}</b></span><span><small>REQUESTER UPDATES</small><b>${request.customerMessages.length}</b></span></div><div class="portal-request-actions">${!request.linkedWorkItem && request.status !== 'Resolved' ? `<button class="portal-small-button" data-action="link-request" data-id="${request.id}">Link LP-3 · 15 min</button>` : ''}${request.linkedWorkItem && request.status !== 'Resolved' ? `<button class="portal-small-button" data-action="resolve-request" data-id="${request.id}" ${linked?.status !== 'Done' ? 'disabled title="Underlying linked work must be Done"' : ''}>Resolve · 15 min</button>` : ''}${request.status !== 'Closed' && request.status !== 'Resolved' ? `<button class="portal-danger-link" data-action="close-request" data-id="${request.id}">Close without resolution</button>` : ''}</div>${request.customerMessages.length ? `<details class="portal-request-history"><summary>Requester history (${request.customerMessages.length})</summary><ul>${request.customerMessages.map((message) => `<li>${escapeHtml(message)}</li>`).join('')}</ul></details>` : ''}</article>`;
  }

  private renderAutomation(): string {
    const audit = this.game.automationAudit.slice(-8).reverse();
    return `${this.pageHeading('AUTOMAYHEM / LAPTOP PROJECT', 'Confirmation automation', 'A rule that changes its trigger field needs a guard, a small dry-run and an audit trail.')}
      <div class="portal-automation-layout"><section class="portal-card portal-rule-card"><div class="portal-rule-heading"><div class="portal-app-mark" style="--app-color:#e56910">A</div><div><span class="portal-eyebrow">AUTO-LP6 · CONFIRMATION RULE</span><h2>${this.game.automationEnabled ? 'Enabled' : 'Draft'}</h2></div><span class="portal-tag ${this.game.automationSafe ? 'tag-green' : this.game.automationEnabled ? 'tag-red' : 'tag-neutral'}">${this.game.automationSafe ? 'SAFE' : this.game.automationEnabled ? 'UNSAFE' : 'DISABLED'}</span></div><div class="portal-rule-flow"><div><small>WHEN</small><b>Request status changes</b></div><span>→</span><div><small>IF</small><b>Category = hardware</b></div><span>→</span><div><small>THEN</small><b>Set Awaiting Approval</b></div></div><div class="portal-guard-row"><div><b>Loop guard</b><small>Status is not already Awaiting Approval</small></div><button class="portal-toggle ${this.game.automationGuard ? 'is-on' : ''}" data-action="toggle-guard" role="switch" aria-checked="${this.game.automationGuard}" ${this.game.automationEnabled ? 'disabled' : ''}><span></span><b>${this.game.automationGuard ? 'On' : 'Off'}</b></button></div><div class="portal-budget-row"><span>Daily run budget</span><b>${this.game.automationRunsToday} / ${this.game.automationBudget}</b></div><div class="portal-button-row"><button class="portal-secondary" data-action="dry-run">Run dry-run on 3 requests · free</button><button class="portal-primary" data-action="enable-automation" ${this.game.automationEnabled ? 'disabled' : ''}>${this.game.automationEnabled ? 'Rule enabled' : this.game.automationGuard ? 'Enable rule · 15 min' : 'Enable anyway · risky · 15 min'}</button></div>${this.lastDryRun ? `<div class="portal-dryrun-result ${this.lastDryRun.safe ? 'is-safe' : 'is-unsafe'}"><b>${this.lastDryRun.safe ? 'Dry-run passed' : 'Loop detected'}</b><span>${this.lastDryRun.checked} checked · ${this.lastDryRun.actions} action · ${this.lastDryRun.noAction} no action · ${this.lastDryRun.loops} loops</span><small>${escapeHtml(this.lastDryRun.detail)}</small></div>` : ''}</section>
      <section class="portal-card"><div class="portal-card-heading"><div><span class="portal-eyebrow">AUDIT LOG</span><h2>Recent runs</h2></div><span class="portal-count-badge">${this.game.automationAudit.length}</span></div>${audit.length ? `<div class="portal-audit-list">${audit.map((entry) => `<div><span class="portal-audit-result audit-${entry.result.toLowerCase().replace(/ /g, '-') }" aria-label="${escapeHtml(entry.result)}">●</span><span><b>${escapeHtml(entry.result)}</b><small>${escapeHtml(entry.itemId)} · ${escapeHtml(entry.detail)}</small></span><time>Tick ${entry.tick}</time></div>`).join('')}</div>` : '<div class="portal-empty-state"><b>No audit entries yet</b><span>Dry-run the small sample before enabling.</span></div>'}</section></div>
      <div class="portal-source-warning"><b>Safe sequence:</b> add guard → dry-run sample → inspect action/no-action/loop counts → enable. A test is required even if you choose the unsafe route.</div>`;
  }

  private renderRovo(): string {
    const result = this.game.rovoAnswer('lead');
    return `${this.pageHeading('ROVOLUTION / PROJECT ASSISTANT', 'Answers with sources', 'Helpful summaries are suggestions. Verify the cited page before changing the project.')}
      <section class="portal-rovo-card"><div class="portal-rovo-avatar">R</div><div class="portal-rovo-answer"><span class="portal-eyebrow">SOURCE-AWARE SUMMARY</span><p>${escapeHtml(result.answer)}</p><div class="portal-rovo-meta"><span>Confidence <b>${result.confidence}%</b></span><span>Access <b>${result.sourceIds.length ? 'Allowed' : 'Restricted'}</b></span><span>Verification <b class="${this.game.rovoVerified ? 'text-success' : 'text-warning'}">${this.game.rovoVerified ? 'Verified' : 'Not verified'}</b></span></div><div class="portal-rovo-sources"><b>CITED SOURCES</b>${result.sourceIds.length ? result.sourceIds.map((id) => `<button data-action="document:${id}">${id} ↗</button>`).join('') : '<span>No accessible source</span>'}</div></div></section>
      <div class="portal-rovo-actions">${result.sourceIds.length ? `<button class="portal-primary" data-action="verify-rovo">Verify cited source trail</button>` : `<button class="portal-secondary" data-action="open-current">Find current source in ConFlooence</button>`}<button class="portal-danger-button" data-action="accept-rovo">Accept unsupported “default office” assumption</button></div>
      <div class="portal-source-warning"><b>Source check:</b> DOC-CURRENT supports employee, department, laptop type and business justification. It does not support a default-office delivery claim.</div>`;
  }

  private renderPeople(): string {
    const people: Array<{ id: DeveloperId; role: string; description: string }> = [
      { id: 'mina', role: 'Backend · Integrations', description: 'Queue routing, API connections and source-sensitive implementation.' },
      { id: 'jules', role: 'Frontend', description: 'Request form, required fields and invalid-input handling.' },
      { id: 'ash', role: 'QA · DevOps · Systems', description: 'Approval paths, automation safety and lifecycle tests.' },
    ];
    return `${this.pageHeading('PEOPLE / LAPTOP PROJECT', 'Your teammates', 'The portal brings the work together. Ownership, implementation and review still need a conversation.')}
      <div class="portal-people-grid">${people.map((person) => {
        const developer = this.game.developers.get(person.id)!;
        const assigned = developer.assigned.map((id) => this.game.workItems.get(id)).filter((item): item is WorkItem => !!item && item.status !== 'Done' && item.status !== 'Cancelled');
        return `<article class="portal-person-card"><div class="portal-person-head"><span class="portal-avatar portal-avatar-${person.id}">${person.id[0].toUpperCase()}</span><div><h2>${titleCase(person.id)}</h2><small>${person.role}</small></div><span class="portal-focus">${developer.focus} focus</span></div><p>${person.description}</p><div class="portal-person-stats"><span><small>CAPACITY</small><b>${developer.capacity}h</b></span><span><small>STRESS</small><b>${developer.stress}</b></span><span><small>TRUST</small><b>${developer.trust}</b></span></div><div class="portal-person-work"><b>Assigned work</b>${assigned.length ? assigned.map((item) => `<button data-action="issue:${item.id}"><span>${item.id}</span>${escapeHtml(item.title)}<small>${item.remaining.toFixed(1)}h · ${escapeHtml(item.status)}</small></button>`).join('') : '<span class="portal-muted">No active assignments</span>'}</div><button class="portal-primary portal-full-button" data-action="talk" data-id="${person.id}">Talk to ${titleCase(person.id)} <span>↗</span></button></article>`;
      }).join('')}</div>`;
  }
}
