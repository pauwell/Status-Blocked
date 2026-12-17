export type DeveloperId = 'mina' | 'jules' | 'ash';
export type Skill = 'backend' | 'frontend' | 'qa' | 'devops' | 'integrations' | 'documentation' | 'systems';
export type WorkStatus = 'Backlog' | 'Ready' | 'In Progress' | 'Review' | 'Done' | 'Blocked' | 'Needs Information' | 'Reopened' | 'Cancelled';
export type CampaignPhase = 'Morning Triage' | 'Planning' | 'Work Period' | 'End of Day';
export type BlockerCode = 'requirements' | 'permission' | 'dependency' | 'documentation' | 'required-field' | 'automation-loop' | 'access' | 'review';

export interface Blocker {
  code: BlockerCode;
  message: string;
  hard: boolean;
}

export interface WorkItem {
  id: string;
  title: string;
  type: 'Analysis' | 'Frontend' | 'Backend' | 'Configuration' | 'QA' | 'Automation' | 'Service';
  priority: 1 | 2 | 3;
  status: WorkStatus;
  estimate: number;
  remaining: number;
  assignee: DeveloperId | 'lead' | null;
  requiredSkills: Partial<Record<Skill, 1 | 2 | 3>>;
  clarity: 0 | 1 | 2;
  acceptanceCriteria: string[];
  satisfiedCriteria: string[];
  dependencies: string[];
  linkedDocuments: string[];
  blockers: Blocker[];
  qualityRisk: number;
  qaComplete: boolean;
  history: string[];
}

export interface WorkflowTransition {
  from: WorkStatus;
  to: WorkStatus;
  roles: Set<string>;
  requiredFields: Set<string>;
  enabled: boolean;
}

export interface Developer {
  id: DeveloperId;
  skills: Partial<Record<Skill, 1 | 2 | 3>>;
  capacity: number;
  focus: number;
  stress: number;
  trust: number;
  access: Set<string>;
  assigned: string[];
  interruptionsThisDay: number;
}

export interface KnowledgePage {
  id: string;
  title: string;
  owner: string;
  updatedDay: number;
  audience: 'employees' | 'contractors';
  superseded: boolean;
  linkedWorkItems: string[];
  readableBy: Set<DeveloperId | 'lead'>;
  claims: string[];
}

export interface ServiceRequest {
  id: string;
  requester: string;
  category: string;
  urgency: 1 | 2 | 3;
  parentId: string | null;
  status: 'Open' | 'Waiting' | 'Resolved' | 'Closed';
  linkedWorkItem: string | null;
  responseTicksRemaining: number;
  resolutionTicksRemaining: number;
  responded: boolean;
  responseBreached: boolean;
  resolutionBreached: boolean;
  internalNotes: string[];
  customerMessages: string[];
}

export interface AutomationAudit {
  tick: number;
  ruleId: string;
  itemId: string;
  result: 'Succeeded' | 'No action' | 'Failed' | 'Loop prevented' | 'Throttled' | 'Permission denied';
  detail: string;
}

export interface SimulationEvent {
  tick: number;
  day: number;
  kind: string;
  message: string;
  delta?: Partial<Pick<GameMetrics, 'delivery' | 'quality' | 'morale' | 'processDebt'>>;
}

export interface GameMetrics {
  delivery: number;
  quality: number;
  morale: number;
  processDebt: number;
}

export interface TickReport {
  tick: number;
  progress: Array<{ itemId: string; developerId: DeveloperId; amount: number; completed: boolean }>;
  events: SimulationEvent[];
  automations: AutomationAudit[];
}

export interface ActionPreview {
  action: string;
  minutes: number;
  available: boolean;
  reason?: string;
}

const clamp = (value: number, min = 0, max = 100): number => Math.min(max, Math.max(min, value));
const hasBlocker = (item: WorkItem, code: BlockerCode): boolean => item.blockers.some((blocker) => blocker.code === code);

function blocker(code: BlockerCode, message: string, hard = true): Blocker {
  return { code, message, hard };
}

function createWorkItem(input: Omit<WorkItem, 'satisfiedCriteria' | 'blockers' | 'history' | 'qaComplete'> & { blockers?: Blocker[] }): WorkItem {
  return { ...input, satisfiedCriteria: [], blockers: input.blockers ?? [], history: [`Day 1: created in ${input.status}.`], qaComplete: false };
}

/** Deterministic, presentation-independent campaign rules and shared project data. */
export class GameplaySimulation {
  day = 1;
  phase: CampaignPhase = 'Morning Triage';
  tick = 0;
  ticksPerDay = 8;
  ticksRemaining = 8;
  metrics: GameMetrics = { delivery: 0, quality: 78, morale: 72, processDebt: 18 };
  readonly developers = new Map<DeveloperId, Developer>();
  readonly workItems = new Map<string, WorkItem>();
  readonly documents = new Map<string, KnowledgePage>();
  readonly requests = new Map<string, ServiceRequest>();
  readonly workflow = new Map<string, WorkflowTransition>();
  readonly sharedWorkflow = new Map<string, WorkflowTransition>();
  readonly requiredFields = new Set<string>(['component', 'riskClass', 'testPlan', 'businessValue']);
  readonly boardColumnStatuses = new Set<WorkStatus>(['Backlog', 'Ready', 'In Progress', 'Review', 'Done']);
  readonly approvalTransitionFields = new Set<string>(['businessValue']);
  readonly automationAudit: AutomationAudit[] = [];
  readonly events: SimulationEvent[] = [];
  readonly eventHistory: string[] = [];
  readonly completedMilestones = new Set<string>();
  automationEnabled = false;
  automationGuard = false;
  automationBudget = 24;
  automationRunsToday = 0;
  minutesRemaining = 480;
  readonly minutesPerDay = 480;
  sharedWorkflowImpact = ['Payroll Operations'];
  private lastAutomationSampleSafe = false;
  private lastAutomationSampleTested = false;
  private acceptedRequirements = false;
  private rovoVerifiedValue = false;
  private workflowIsolated = false;
  readonly delegated = new Set<DeveloperId>();
  reportShown = false;
  private ruleChain = new Set<string>();

  get delivery(): number { return this.metrics.delivery; }
  set delivery(value: number) { this.metrics.delivery = clamp(value); }
  get quality(): number { return this.metrics.quality; }
  set quality(value: number) { this.metrics.quality = clamp(value); }
  get morale(): number { return this.metrics.morale; }
  set morale(value: number) { this.metrics.morale = clamp(value); }
  get processDebt(): number { return this.metrics.processDebt; }
  set processDebt(value: number) { this.metrics.processDebt = clamp(value); }
  get clockLabel(): string {
    const minutes = 9 * 60 + this.minutesPerDay - this.minutesRemaining;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  }
  get docsVerified(): boolean { return !!this.workItems.get('LP-3')?.linkedDocuments.includes('DOC-CURRENT'); }
  get workflowFixed(): boolean { return this.workflow.get('ready-to-progress')?.roles.has('developer') === true && !this.approvalTransitionFields.has('businessValue'); }
  get workflowCopyIsolated(): boolean { return this.workflowIsolated; }
  get requestsTriaged(): boolean { return [...this.requests.values()].filter((request) => request.parentId).length === 2; }
  get automationSafe(): boolean { return this.automationEnabled && this.automationGuard; }
  get rovoVerified(): boolean { return this.rovoVerifiedValue; }
  set rovoVerified(value: boolean) { this.rovoVerifiedValue = value; }

  constructor() { this.reset(); }

  reset(): void {
    this.day = 1;
    this.phase = 'Morning Triage';
    this.tick = 0;
    this.ticksPerDay = 8;
    this.ticksRemaining = 8;
    this.minutesRemaining = this.minutesPerDay;
    this.metrics = { delivery: 0, quality: 78, morale: 72, processDebt: 18 };
    this.developers.clear(); this.workItems.clear(); this.documents.clear(); this.requests.clear(); this.workflow.clear(); this.sharedWorkflow.clear();
    this.automationAudit.length = 0; this.events.length = 0; this.eventHistory.length = 0; this.completedMilestones.clear();
    this.requiredFields.clear(); ['component', 'riskClass', 'testPlan', 'businessValue'].forEach((field) => this.requiredFields.add(field));
    this.boardColumnStatuses.clear(); (['Backlog', 'Ready', 'In Progress', 'Review', 'Done'] as WorkStatus[]).forEach((status) => this.boardColumnStatuses.add(status));
    this.approvalTransitionFields.clear(); this.approvalTransitionFields.add('businessValue');
    this.automationEnabled = false; this.automationGuard = false; this.automationBudget = 24; this.automationRunsToday = 0;
    this.lastAutomationSampleSafe = false; this.lastAutomationSampleTested = false; this.acceptedRequirements = false; this.rovoVerifiedValue = false; this.reportShown = false; this.delegated.clear(); this.ruleChain.clear();
    this.workflowIsolated = false;

    this.developers.set('mina', { id: 'mina', skills: { backend: 3, integrations: 3, documentation: 1 }, capacity: 3, focus: 82, stress: 34, trust: 62, access: new Set(['laptop-project', 'service-desk']), assigned: [], interruptionsThisDay: 0 });
    this.developers.set('jules', { id: 'jules', skills: { frontend: 3, documentation: 1 }, capacity: 3, focus: 76, stress: 29, trust: 65, access: new Set(['laptop-project', 'service-desk']), assigned: [], interruptionsThisDay: 0 });
    this.developers.set('ash', { id: 'ash', skills: { qa: 3, devops: 2, systems: 2 }, capacity: 2, focus: 91, stress: 21, trust: 70, access: new Set(['laptop-project', 'service-desk']), assigned: [], interruptionsThisDay: 0 });

    this.workflow.set('ready-to-progress', { from: 'Ready', to: 'In Progress', roles: new Set(['project-admin']), requiredFields: new Set(), enabled: true });
    this.workflow.set('progress-to-review', { from: 'In Progress', to: 'Review', roles: new Set(['developer']), requiredFields: new Set(['testPlan']), enabled: true });
    this.workflow.set('review-to-done', { from: 'Review', to: 'Done', roles: new Set(['qa']), requiredFields: new Set(['component', 'riskClass']), enabled: true });
    this.workflow.set('reopened-to-progress', { from: 'Reopened', to: 'In Progress', roles: new Set(['developer']), requiredFields: new Set(), enabled: true });
    this.workflow.forEach((transition, id) => this.sharedWorkflow.set(id, { ...transition, roles: new Set(transition.roles), requiredFields: new Set(transition.requiredFields) }));

    this.workItems.set('LP-1', createWorkItem({ id: 'LP-1', title: 'Define request requirements', type: 'Analysis', priority: 3, status: 'Backlog', estimate: 1, remaining: 1, assignee: 'lead', requiredSkills: { documentation: 1 }, clarity: 0, acceptanceCriteria: ['employee', 'department', 'laptop type', 'business justification', 'current provisioning guide linked'], dependencies: [], linkedDocuments: [], blockers: [blocker('requirements', 'Management requested a portal but has not confirmed required fields.')], qualityRisk: 2 }));
    this.workItems.set('LP-2', createWorkItem({ id: 'LP-2', title: 'Build request form', type: 'Frontend', priority: 3, status: 'Ready', estimate: 3, remaining: 3, assignee: null, requiredSkills: { frontend: 2 }, clarity: 1, acceptanceCriteria: ['all required form fields are captured', 'invalid request path is handled'], dependencies: ['LP-1'], linkedDocuments: [], blockers: [blocker('permission', 'Ready → In Progress is restricted to the Project Administrator.')], qualityRisk: 2 }));
    this.workItems.set('LP-3', createWorkItem({ id: 'LP-3', title: 'Implement request routing', type: 'Backend', priority: 3, status: 'Ready', estimate: 3, remaining: 3, assignee: null, requiredSkills: { backend: 2, integrations: 2 }, clarity: 1, acceptanceCriteria: ['requests route to the employee equipment queue'], dependencies: ['LP-1'], linkedDocuments: [], blockers: [blocker('documentation', 'Queue/category mapping has no verified source linked to this work item.')], qualityRisk: 2 }));
    this.workItems.set('LP-4', createWorkItem({ id: 'LP-4', title: 'Configure approval workflow', type: 'Configuration', priority: 2, status: 'Ready', estimate: 2, remaining: 2, assignee: null, requiredSkills: { systems: 2 }, clarity: 1, acceptanceCriteria: ['approval is recorded for requests that need it'], dependencies: ['LP-1'], linkedDocuments: [], blockers: [blocker('required-field', 'Business Value is mandatory on every transition although justification is already collected.')], qualityRisk: 2 }));
    this.workItems.set('LP-5', createWorkItem({ id: 'LP-5', title: 'QA request lifecycle', type: 'QA', priority: 2, status: 'Backlog', estimate: 2, remaining: 2, assignee: null, requiredSkills: { qa: 2 }, clarity: 2, acceptanceCriteria: ['normal request path passes', 'rejected/invalid path passes', 'test result is linked'], dependencies: ['LP-2', 'LP-3', 'LP-4'], linkedDocuments: [], blockers: [blocker('dependency', 'Form, routing and approval workflow must be ready before QA can start.')], qualityRisk: 3 }));
    this.workItems.set('LP-6', createWorkItem({ id: 'LP-6', title: 'Create confirmation automation', type: 'Automation', priority: 2, status: 'Ready', estimate: 1, remaining: 1, assignee: null, requiredSkills: { systems: 1, integrations: 1 }, clarity: 1, acceptanceCriteria: ['confirmation is sent once after request creation'], dependencies: ['LP-3'], linkedDocuments: [], blockers: [blocker('automation-loop', 'Starter rule watches status changes and changes the watched status again.')], qualityRisk: 3 }));

    this.documents.set('DOC-OLD', { id: 'DOC-OLD', title: 'Laptop Provisioning — 2022', owner: 'Former IT Owner', updatedDay: -4, audience: 'employees', superseded: false, linkedWorkItems: [], readableBy: new Set(['lead', 'mina', 'jules', 'ash']), claims: ['routes to legacy queue'] });
    this.documents.set('DOC-CONTRACT', { id: 'DOC-CONTRACT', title: 'Hardware Requests — Contractors', owner: 'People Operations', updatedDay: 1, audience: 'contractors', superseded: false, linkedWorkItems: [], readableBy: new Set(['lead', 'ash']), claims: ['contractor-only request steps'] });
    this.documents.set('DOC-CURRENT', { id: 'DOC-CURRENT', title: 'Employee Equipment Requests', owner: 'IT Operations', updatedDay: 1, audience: 'employees', superseded: false, linkedWorkItems: ['LP-3'], readableBy: new Set(['lead', 'ash']), claims: ['employee equipment queue', 'category-to-queue routing map', 'employee laptop request fields'] });

    this.requests.set('HD-421', { id: 'HD-421', requester: 'Rae', category: 'hardware-outage', urgency: 3, parentId: null, linkedWorkItem: null, status: 'Open', responseTicksRemaining: 2, resolutionTicksRemaining: 5, responded: false, responseBreached: false, resolutionBreached: false, internalNotes: [], customerMessages: [] });
    this.requests.set('HD-422', { id: 'HD-422', requester: 'Sam', category: 'hardware-outage', urgency: 3, parentId: null, linkedWorkItem: null, status: 'Open', responseTicksRemaining: 2, resolutionTicksRemaining: 5, responded: false, responseBreached: false, resolutionBreached: false, internalNotes: [], customerMessages: [] });
    this.requests.set('HD-423', { id: 'HD-423', requester: 'Lee', category: 'hardware-outage', urgency: 2, parentId: null, linkedWorkItem: null, status: 'Open', responseTicksRemaining: 3, resolutionTicksRemaining: 6, responded: false, responseBreached: false, resolutionBreached: false, internalNotes: [], customerMessages: [] });
    this.log('campaign-reset', 'Day 1 opened with LP-1 through LP-6, three duplicate outage requests and an inspectable blocker on each stalled workstream.');
  }

  previewAction(action: string, minutes = 15): ActionPreview {
    return this.phase !== 'End of Day' && this.minutesRemaining >= minutes
      ? { action, minutes, available: true }
      : { action, minutes, available: false, reason: `Not enough time remains today. End the workday to continue tomorrow.` };
  }

  inspectWorkItem(id: string): WorkItem | undefined { return this.workItems.get(id); }
  inspectDeveloper(id: DeveloperId): Developer | undefined { return this.developers.get(id); }

  boardItems(): { visible: WorkItem[]; hiddenByStatus: WorkItem[] } {
    const matches = (item: WorkItem) => this.boardColumnStatuses.has(item.status);
    return { visible: [...this.workItems.values()].filter(matches), hiddenByStatus: [...this.workItems.values()].filter((item) => !matches(item)) };
  }

  setBoardStatusMapped(status: WorkStatus, mapped: boolean): { ok: boolean; reason?: string } {
    if (this.boardColumnStatuses.has(status) === mapped) return { ok: true };
    if (!this.spendTime(15, `Map ${status} board column`)) return { ok: false, reason: 'Not enough time remains today.' };
    if (mapped) this.boardColumnStatuses.add(status); else this.boardColumnStatuses.delete(status);
    this.log('board-mapping', mapped ? `${status} mapped to a visible board column.` : `${status} is not mapped to a board column; matching work items remain in the project.`);
    return { ok: true };
  }

  assignTask(itemId: string, developerId: DeveloperId): { ok: boolean; reason?: string } {
    const item = this.workItems.get(itemId);
    const developer = this.developers.get(developerId);
    if (!item || !developer) return { ok: false, reason: 'Work item or developer was not found.' };
    if (item.assignee === developerId) return { ok: true };
    if (item.status === 'Done' || item.status === 'Cancelled') return { ok: false, reason: 'Completed work cannot be reassigned.' };
    if (!developer.access.has('laptop-project')) return { ok: false, reason: `${developerId} cannot access the laptop project.` };
    const inaccessible = item.linkedDocuments.find((pageId) => !this.documents.get(pageId)?.readableBy.has(developerId));
    if (inaccessible) return { ok: false, reason: `${developerId} cannot read linked source ${inaccessible}; grant access, provide an approved excerpt or choose another owner.` };
    if (item.dependencies.some((id) => this.workItems.get(id)?.status !== 'Done')) return { ok: false, reason: 'A hard dependency is not complete.' };
    const owned = developer.assigned.map((id) => this.workItems.get(id)).filter((work): work is WorkItem => !!work && work.remaining > 0);
    const load = owned.reduce((sum, work) => sum + work.remaining, 0);
    const skillMatch = Object.entries(item.requiredSkills).some(([skill, level]) => (developer.skills[skill as Skill] ?? 0) >= (level ?? 1));
    if (!skillMatch && item.clarity !== 0) return { ok: false, reason: 'No matching skill is available; mark this as exploratory before assigning.' };
    if (!this.spendTime(15, `Assign ${itemId} to ${developerId}`)) return { ok: false, reason: 'Not enough time remains today.' };
    if (item.assignee) this.unassign(item, item.assignee);
    item.assignee = developerId;
    developer.assigned.push(itemId);
    this.delegated.add(developerId);
    this.clearBlocker(itemId, 'dependency');
    if (load + item.remaining > developer.capacity) {
      developer.stress = clamp(developer.stress + 8);
      developer.focus = clamp(developer.focus - 8);
      this.metrics.morale = clamp(this.metrics.morale - 2);
      this.log('overload', `${developerId} is now over capacity after assignment to ${itemId}.`, { morale: -2 });
    }
    if (!this.isStrongFit(item, developer)) developer.trust = clamp(developer.trust - 2);
    item.history.push(`Day ${this.day}: assigned to ${developerId}.`);
    this.log('assignment', `${itemId} assigned to ${developerId}; load ${load + item.remaining}/${developer.capacity}.`);
    return { ok: true };
  }

  reassignTask(itemId: string, developerId: DeveloperId): { ok: boolean; reason?: string } {
    const item = this.workItems.get(itemId);
    if (!item) return { ok: false, reason: 'Work item was not found.' };
    if (item.assignee === developerId) return { ok: true };
    if (!this.previewAction('Reassign work').available) return { ok: false, reason: 'Not enough time remains today.' };
    if (item.assignee && item.assignee !== 'lead') {
      const previous = this.developers.get(item.assignee);
      if (previous) {
        previous.focus = clamp(previous.focus - 8);
        previous.stress = clamp(previous.stress + 4);
        previous.interruptionsThisDay += 1;
      }
    }
    const result = this.assignTask(itemId, developerId);
    if (result.ok) {
      const next = this.developers.get(developerId);
      if (next) { next.focus = clamp(next.focus - 4); next.interruptionsThisDay += 1; }
      item.history.push(`Day ${this.day}: reassigned to ${developerId}; context switch recorded.`);
    }
    return result;
  }

  fixDeveloperTransitionPermission(): { ok: boolean; reason?: string } {
    if (!this.workflowIsolated && this.sharedWorkflowImpact.length) return { ok: false, reason: `This scheme is shared with ${this.sharedWorkflowImpact.join(', ')}. Clone it for this project before editing.` };
    if (!this.spendTime(15, 'Fix Ready → In Progress permission')) return { ok: false, reason: 'Not enough time remains today.' };
    const transition = this.workflow.get('ready-to-progress');
    transition?.roles.add('developer');
    this.clearBlocker('LP-2', 'permission');
    this.workItems.get('LP-2')?.history.push(`Day ${this.day}: developer role added to Ready → In Progress.`);
    this.metrics.processDebt = clamp(this.metrics.processDebt - 2);
    this.log('workflow-change', this.workflowIsolated ? 'Laptop-project workflow clone now permits developers to start LP-2.' : `Shared Ready → In Progress now permits developers; impacted spaces: ${this.sharedWorkflowImpact.join(', ')}.`);
    return { ok: true };
  }

  isolateLaptopWorkflow(): { ok: boolean; reason?: string } {
    if (this.workflowIsolated) return { ok: true };
    if (!this.spendTime(15, 'Clone shared workflow for laptop project')) return { ok: false, reason: 'Not enough time remains today.' };
    const shared = this.workflow.get('ready-to-progress');
    if (shared) this.workflow.set('ready-to-progress', { ...shared, roles: new Set(shared.roles) });
    this.workflowIsolated = true;
    this.metrics.processDebt = clamp(this.metrics.processDebt + 2);
    this.log('workflow-isolated', `Created a laptop-project workflow copy; ${this.sharedWorkflowImpact.join(', ')} keep the original.`, { processDebt: 2 });
    return { ok: true };
  }

  progressDay(): void { this.finishDay(); }

  requestAdministratorWorkaround(): { ok: boolean; reason?: string } {
    const preview = this.previewAction('Ask Project Administrator to transition LP-2');
    if (!preview.available) return { ok: false, reason: preview.reason };
    const item = this.workItems.get('LP-2');
    if (!item) return { ok: false, reason: 'LP-2 was not found.' };
    if (item.dependencies.some((dependencyId) => this.workItems.get(dependencyId)?.status !== 'Done')) return { ok: false, reason: 'The administrator can transition LP-2 only after LP-1 requirements are accepted.' };
    this.spendTime(15, 'Ask Project Administrator to transition LP-2');
    this.clearBlocker('LP-2', 'permission');
    item.status = 'In Progress';
    item.history.push(`Day ${this.day}: Project Administrator performed the transition as a one-off workaround.`);
    this.metrics.processDebt = clamp(this.metrics.processDebt + 3);
    this.log('permission-workaround', 'Project Administrator transitioned LP-2; this workaround adds a manual handoff and process debt.', { processDebt: 3 });
    return { ok: true };
  }

  transitionWorkItem(itemId: string, target: WorkStatus, actor: { id: DeveloperId | 'lead'; roles: Set<string> }, fields: Record<string, string> = {}): { ok: boolean; reason?: string } {
    const item = this.workItems.get(itemId);
    if (!item) return { ok: false, reason: 'Work item was not found.' };
    const transition = [...this.workflow.values()].find((candidate) => candidate.from === item.status && candidate.to === target && candidate.enabled);
    if (!transition) return { ok: false, reason: `No enabled transition exists from ${item.status} to ${target}.` };
    if (![...transition.roles].some((role) => actor.roles.has(role))) return { ok: false, reason: `Transition is visible but requires one of: ${[...transition.roles].join(', ')}.` };
    const missing = [...transition.requiredFields].filter((field) => this.requiredFields.has(field) && !fields[field]?.trim());
    if (missing.length) return { ok: false, reason: `Required fields are missing: ${missing.join(', ')}.` };
    if (target === 'In Progress' && item.dependencies.some((dependencyId) => this.workItems.get(dependencyId)?.status !== 'Done')) return { ok: false, reason: `Unmet hard dependency: ${item.dependencies.find((dependencyId) => this.workItems.get(dependencyId)?.status !== 'Done')}.` };
    if (target === 'In Progress' && item.blockers.some((entry) => entry.hard)) return { ok: false, reason: item.blockers.find((entry) => entry.hard)?.message };
    if (target === 'Done' && (item.remaining > 0 || !this.criteriaSatisfied(item) || (item.type === 'QA' && !item.qaComplete))) return { ok: false, reason: 'Effort, acceptance criteria or QA review is incomplete.' };
    item.status = target;
    if (target === 'In Progress') item.blockers = item.blockers.filter((entry) => !entry.hard);
    item.history.push(`Day ${this.day}, tick ${this.tick}: ${actor.id} transitioned to ${target}.`);
    this.log('transition', `${itemId} moved to ${target} by ${actor.id}.`);
    if (target === 'Done') {
      for (const dependent of this.workItems.values()) {
        if (dependent.status === 'Backlog' && dependent.dependencies.length && dependent.dependencies.every((id) => this.workItems.get(id)?.status === 'Done')) {
          this.clearBlocker(dependent.id, 'dependency');
          dependent.status = 'Ready';
          this.log('dependency-ready', `${dependent.id} dependencies are complete; the item is Ready.`);
        }
      }
    }
    return { ok: true };
  }

  resolveRequirements(fields: string[]): { ok: boolean; reason?: string } {
    const item = this.workItems.get('LP-1');
    if (!item) return { ok: false, reason: 'LP-1 is missing.' };
    const required = ['employee', 'department', 'laptop type', 'business justification'];
    const missing = required.filter((field) => !fields.includes(field));
    if (missing.length) return { ok: false, reason: `Requirements still need: ${missing.join(', ')}.` };
    if (!this.spendTime(15, 'Confirm request requirements')) return { ok: false, reason: 'Not enough time remains today.' };
    item.satisfiedCriteria = [...required];
    item.remaining = 0;
    item.clarity = 2;
    this.acceptedRequirements = true;
    this.clearBlocker('LP-1', 'requirements');
    item.status = item.linkedDocuments.includes('DOC-CURRENT') ? 'Done' : 'Ready';
    item.history.push(`Day ${this.day}: request fields agreed and requirements accepted.`);
    for (const id of ['LP-2', 'LP-3', 'LP-4']) {
      const dependent = this.workItems.get(id);
      if (!dependent) continue;
      this.clearBlocker(id, 'dependency');
    }
    this.log('requirements-accepted', 'LP-1 now captures employee, department, laptop type and business justification.');
    return { ok: true };
  }

  linkAuthoritativeDocument(pageId: string, itemId: string, readerId: DeveloperId | 'lead'): { ok: boolean; reason?: string } {
    const page = this.documents.get(pageId);
    const item = this.workItems.get(itemId);
    if (!page || !item) return { ok: false, reason: 'Document or work item was not found.' };
    if (page.superseded) return { ok: false, reason: `${page.title} is marked superseded.` };
    if (page.audience !== 'employees') return { ok: false, reason: 'This page is for contractors, not employees.' };
    if (!page.readableBy.has(readerId)) return { ok: false, reason: `${readerId} cannot read this page; access must be granted or work reassigned.` };
    if (page.id !== 'DOC-CURRENT') return { ok: false, reason: 'This page is not the current IT Operations source linked from the employee equipment project.' };
    if (item.assignee && item.assignee !== 'lead' && !page.readableBy.has(item.assignee)) return { ok: false, reason: `${item.assignee} cannot read the linked page yet. Grant access or reassign this item.` };
    if (!item.linkedDocuments.includes(pageId) && !this.spendTime(15, `Link ${pageId} to ${itemId}`)) return { ok: false, reason: 'Not enough time remains today.' };
    if (!item.linkedDocuments.includes(pageId)) item.linkedDocuments.push(pageId);
    if (!page.linkedWorkItems.includes(itemId)) page.linkedWorkItems.push(itemId);
    item.satisfiedCriteria = [...new Set([...item.satisfiedCriteria, 'current provisioning guide linked'])];
    if (itemId === 'LP-1') item.satisfiedCriteria = [...new Set([...item.satisfiedCriteria, 'current provisioning guide identified'])];
    if (itemId === 'LP-3') item.satisfiedCriteria = [...new Set([...item.satisfiedCriteria, 'requests route to the employee equipment queue'])];
    this.clearBlocker(itemId, 'documentation');
    if (itemId === 'LP-3') { item.clarity = 2; this.clearBlocker('LP-3', 'access'); }
    if (itemId === 'LP-1' && this.acceptedRequirements && this.criteriaSatisfied(item)) item.status = 'Done';
    item.history.push(`Day ${this.day}: linked ${pageId} (${page.owner}, updated day ${page.updatedDay}).`);
    this.log('document-linked', `${pageId} linked to ${itemId}; provenance and employee audience verified.`);
    return { ok: true };
  }

  grantDocumentAccess(pageId: string, developerId: DeveloperId): { ok: boolean; reason?: string } {
    const page = this.documents.get(pageId);
    if (!page) return { ok: false, reason: 'Document was not found.' };
    if (page.readableBy.has(developerId)) return { ok: true };
    if (!this.spendTime(15, `Grant ${developerId} access to ${pageId}`)) return { ok: false, reason: 'Not enough time remains today.' };
    page.readableBy.add(developerId);
    this.log('access-granted', `${developerId} can now read ${pageId}.`);
    return { ok: true };
  }

  markDocumentSuperseded(pageId: string): { ok: boolean; reason?: string } {
    const page = this.documents.get(pageId);
    if (!page) return { ok: false, reason: 'Document was not found.' };
    if (page.superseded) return { ok: true };
    if (!this.spendTime(15, `Mark ${pageId} superseded`)) return { ok: false, reason: 'Not enough time remains today.' };
    page.superseded = true;
    this.metrics.processDebt = clamp(this.metrics.processDebt - 2);
    this.log('document-superseded', `${pageId} marked superseded; search results now distinguish it from the current source.`, { processDebt: -2 });
    return { ok: true };
  }

  searchDocuments(query: string, readerId: DeveloperId | 'lead'): KnowledgePage[] {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.documents.values()]
      .filter((page) => page.readableBy.has(readerId) && terms.some((term) => page.title.toLowerCase().includes(term) || page.claims.some((claim) => claim.toLowerCase().includes(term))))
      .sort((a, b) => Number(a.superseded) - Number(b.superseded) || b.updatedDay - a.updatedDay || a.title.localeCompare(b.title));
  }

  removeUnusedBusinessValueField(): { ok: boolean; reason?: string } {
    if (!this.approvalTransitionFields.has('businessValue')) return { ok: true };
    if (!this.spendTime(15, 'Remove unused Business Value')) return { ok: false, reason: 'Not enough time remains today.' };
    this.approvalTransitionFields.delete('businessValue');
    this.clearBlocker('LP-4', 'required-field');
    const item = this.workItems.get('LP-4');
    if (item) item.history.push(`Day ${this.day}: removed unused Business Value from this transition only.`);
    this.metrics.processDebt = clamp(this.metrics.processDebt - 3);
    this.log('field-removed', 'Unused Business Value removed from the laptop approval transition; approval itself remains required.', { processDebt: -3 });
    return { ok: true };
  }

  fillBusinessValueWithFiller(): void {
    if (!this.spendTime(15, 'Populate Business Value')) return;
    this.clearBlocker('LP-4', 'required-field');
    this.approvalTransitionFields.add('businessValue');
    this.metrics.quality = clamp(this.metrics.quality - 3);
    this.metrics.processDebt = clamp(this.metrics.processDebt + 5);
    this.log('filler-field', 'Filler business value unblocked LP-4 but weakened data quality and increased process debt.', { quality: -3, processDebt: 5 });
  }

  completeWorkCriterion(itemId: string, criterion: string): { ok: boolean; reason?: string } {
    const item = this.workItems.get(itemId);
    if (!item) return { ok: false, reason: 'Work item was not found.' };
    if (!item.acceptanceCriteria.includes(criterion)) return { ok: false, reason: 'That is not an acceptance criterion on this item.' };
    if (item.remaining > 0) return { ok: false, reason: 'Implementation effort must finish before accepting this criterion.' };
    item.satisfiedCriteria = [...new Set([...item.satisfiedCriteria, criterion])];
    item.history.push(`Day ${this.day}, tick ${this.tick}: accepted criterion “${criterion}”.`);
    this.log('criterion-accepted', `${itemId}: ${criterion}`);
    return { ok: true };
  }

  completeQa(itemId: string, passed: boolean): { ok: boolean; reason?: string } {
    const item = this.workItems.get(itemId);
    if (!item || item.type !== 'QA') return { ok: false, reason: 'This is not a QA work item.' };
    if (item.status !== 'Review' || item.remaining > 0) return { ok: false, reason: 'QA implementation must be in Review before recording a test result.' };
    item.qaComplete = passed;
    if (passed) {
      item.satisfiedCriteria = [...item.acceptanceCriteria];
      this.metrics.quality = clamp(this.metrics.quality + 3);
      this.log('qa-pass', `${itemId} passed its normal and rejected-path checks.`, { quality: 3 });
    } else {
      item.status = 'Reopened'; item.remaining = Math.max(1, item.estimate * 0.25);
      item.blockers.push(blocker('review', 'QA found a reproducible defect; implementation was reopened.', false));
      this.metrics.quality = clamp(this.metrics.quality - item.qualityRisk * 2);
      this.log('qa-fail', `${itemId} failed QA and returned to implementation with a recorded defect.`, { quality: -item.qualityRisk * 2 });
    }
    return { ok: true };
  }

  triageDuplicateRequests(parentId = 'HD-421'): { ok: boolean; reason?: string } {
    const parent = this.requests.get(parentId);
    if (!parent) return { ok: false, reason: 'Parent request was not found.' };
    if (!this.spendTime(15, 'Link duplicate requests and send requester update')) return { ok: false, reason: 'Not enough time remains today.' };
    const duplicates = [...this.requests.values()].filter((request) => request.category === parent.category && request.id !== parent.id && !request.parentId);
    for (const duplicate of duplicates) {
      duplicate.parentId = parent.id;
      duplicate.status = 'Waiting';
      duplicate.internalNotes.push(`Linked to parent incident ${parent.id}; requester history retained.`);
      duplicate.customerMessages.push(`We are tracking this under ${parent.id} and will update you when the incident changes.`);
      duplicate.responded = true;
      duplicate.responseTicksRemaining = Math.max(0, duplicate.responseTicksRemaining - 1);
    }
    parent.internalNotes.push(`Parent incident includes ${duplicates.map((request) => request.id).join(', ')}.`);
    parent.customerMessages.push('We have grouped duplicate reports so the team can focus on one underlying outage.');
    parent.responded = true;
    this.metrics.morale = clamp(this.metrics.morale + 4);
    this.log('requests-linked', `${duplicates.length} duplicate service requests linked to ${parent.id}; requesters received an update.`, { morale: 4 });
    return { ok: true };
  }

  closeRequestWithoutResolution(id: string): { ok: boolean; reason?: string } {
    const request = this.requests.get(id);
    if (!request) return { ok: false, reason: 'Service request was not found.' };
    if (!this.spendTime(15, `Close ${id} without resolving`)) return { ok: false, reason: 'Not enough time remains today.' };
    request.status = 'Closed';
    this.metrics.quality = clamp(this.metrics.quality - 12);
    this.metrics.morale = clamp(this.metrics.morale - 8);
    this.log('premature-close', `${id} was closed before resolution; requester trust and service quality fell.`, { quality: -12, morale: -8 });
    return { ok: true };
  }

  linkRequestToWorkItem(requestId: string, itemId: string): { ok: boolean; reason?: string } {
    const request = this.requests.get(requestId);
    const item = this.workItems.get(itemId);
    if (!request || !item) return { ok: false, reason: 'Request or work item was not found.' };
    if (!this.spendTime(15, `Link ${requestId} to ${itemId}`)) return { ok: false, reason: 'Not enough time remains today.' };
    request.linkedWorkItem = itemId;
    request.internalNotes.push(`Linked to ${itemId} for resolution tracking.`);
    this.log('request-linked-to-work', `${requestId} linked to ${itemId}.`);
    return { ok: true };
  }

  resolveServiceRequest(requestId: string): { ok: boolean; reason?: string } {
    const request = this.requests.get(requestId);
    if (!request) return { ok: false, reason: 'Service request was not found.' };
    if (!request.linkedWorkItem || this.workItems.get(request.linkedWorkItem)?.status !== 'Done') return { ok: false, reason: 'The linked underlying work is not Done; a response does not resolve the request.' };
    if (!this.spendTime(15, `Resolve ${requestId}`)) return { ok: false, reason: 'Not enough time remains today.' };
    request.status = 'Resolved';
    request.customerMessages.push('The underlying issue is resolved. Please reply if you still need help.');
    request.responded = true;
    this.log('request-resolved', `${requestId} resolved after linked work ${request.linkedWorkItem} completed.`);
    return { ok: true };
  }

  testConfirmationAutomation(sampleIds: string[]): { safe: boolean; checked: number; actions: number; noAction: number; loops: number; detail: string } {
    const matching = sampleIds.map((id) => this.requests.get(id)).filter((request): request is ServiceRequest => !!request && request.category.startsWith('hardware'));
    const loops = this.automationGuard ? 0 : matching.length;
    const actions = this.automationGuard ? matching.filter((request) => request.status !== 'Waiting').length : 0;
    const noAction = sampleIds.length - actions - loops;
    const safe = loops === 0;
    this.lastAutomationSampleSafe = safe && matching.length <= 3;
    this.lastAutomationSampleTested = true;
    const detail = loops ? `Loop prevented on ${loops} sample(s): the action changes the watched status.` : `${actions} action(s), ${noAction} no-action, 0 loops; scope is limited to the small sample.`;
    this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: sampleIds.join(','), result: loops ? 'Loop prevented' : actions ? 'Succeeded' : 'No action', detail });
    return { safe: this.lastAutomationSampleSafe, checked: sampleIds.length, actions, noAction, loops, detail };
  }

  configureAutomationGuard(enabled: boolean): void {
    if (!this.spendTime(15, 'Change automation guard')) return;
    this.automationGuard = enabled;
    this.lastAutomationSampleTested = false;
    this.lastAutomationSampleSafe = false;
    if (enabled) this.clearBlocker('LP-6', 'automation-loop');
    else this.addBlocker('LP-6', blocker('automation-loop', 'Starter rule still re-triggers after it changes request status.'));
    this.log('automation-config', enabled ? 'Guard added: do not run if status is already Awaiting Approval.' : 'Loop guard removed; the starter rule remains unsafe.');
  }

  enableConfirmationAutomation(): { ok: boolean; reason?: string } {
    if (!this.lastAutomationSampleTested) return { ok: false, reason: 'Run a dry-run on a small sample before enabling this rule.' };
    if (!this.spendTime(15, 'Enable confirmation automation')) return { ok: false, reason: 'Not enough time remains today.' };
    if (!this.lastAutomationSampleSafe) {
      this.metrics.quality = clamp(this.metrics.quality - 6);
      this.metrics.processDebt = clamp(this.metrics.processDebt + 12);
      this.log('unsafe-automation-enabled', 'A rule with a detected self-trigger loop was enabled anyway; live runs will be loop-prevented and may exhaust the daily budget.', { quality: -6, processDebt: 12 });
    }
    this.automationEnabled = true;
    const item = this.workItems.get('LP-6');
    if (item) {
      item.blockers = [];
      item.remaining = 0;
      item.satisfiedCriteria = [...item.acceptanceCriteria];
      item.status = 'Done';
      item.history.push(`Day ${this.day}: safe rule tested and enabled.`);
    }
    this.log('automation-enabled', 'Confirmation automation enabled after a successful sample test.');
    return { ok: true };
  }

  rovoAnswer(readerId: DeveloperId | 'lead'): { answer: string; sourceIds: string[]; verified: boolean; confidence: number } {
    const current = this.documents.get('DOC-CURRENT');
    const linked = !!this.workItems.get('LP-3')?.linkedDocuments.includes('DOC-CURRENT');
    const source = linked ? current : this.documents.get('DOC-OLD');
    const accessible = !!source?.readableBy.has(readerId);
    if (!accessible) return { answer: 'I cannot access a source for this account; please request access before relying on a summary.', sourceIds: [], verified: false, confidence: 28 };
    if (!linked) return {
      answer: 'The old provisioning page suggests employee name and department are enough, and assumes delivery goes to the default office. This summary may be stale.',
      sourceIds: ['DOC-OLD'], verified: false, confidence: 82,
    };
    return {
      answer: 'The current guide requires employee, department, laptop type and business justification. The default-office delivery claim is not supported by this page.',
      sourceIds: ['DOC-CURRENT'],
      verified: this.acceptedRequirements && !!this.workItems.get('LP-3')?.linkedDocuments.includes('DOC-CURRENT'),
      confidence: 82,
    };
  }

  verifyRovoClaim(readerId: DeveloperId | 'lead', sourceIds: string[]): { ok: boolean; reason?: string } {
    const answer = this.rovoAnswer(readerId);
    if (!answer.sourceIds.length || sourceIds.some((id) => !answer.sourceIds.includes(id))) return { ok: false, reason: 'The cited source is inaccessible or not part of the current answer.' };
    if (sourceIds.includes('DOC-OLD')) return { ok: false, reason: 'The cited page is superseded. Find and link the current employee equipment guide first.' };
    if (!this.workItems.get('LP-3')?.linkedDocuments.includes('DOC-CURRENT')) return { ok: false, reason: 'Link and verify the authoritative document against LP-3 first.' };
    this.log('rovo-verified', 'RovoLution source trail checked against the current employee provisioning guide.');
    this.rovoVerifiedValue = true;
    return { ok: true };
  }

  acceptUnverifiedRovoSuggestion(): void {
    this.metrics.quality = clamp(this.metrics.quality - 8);
    this.metrics.processDebt = clamp(this.metrics.processDebt + 8);
    this.log('unverified-ai-action', 'A plausible but unsupported delivery-location assumption was accepted; verification remains recoverable.', { quality: -8, processDebt: 8 });
  }

  advanceWorkTick(advanceClock = true): TickReport {
    if (this.ticksRemaining <= 0) return { tick: this.tick, progress: [], events: [], automations: [] };
    if (this.phase === 'End of Day') return { tick: this.tick, progress: [], events: [], automations: [] };
    if (advanceClock) this.minutesRemaining = Math.max(0, (this.ticksRemaining - 1) * 60);
    this.phase = 'Work Period';
    this.tick += 1;
    this.ticksRemaining -= 1;
    const startEventCount = this.events.length;
    const startAuditCount = this.automationAudit.length;
    const progress: TickReport['progress'] = [];
    this.ruleChain.clear();

    // Stable order: developer progress, task completion, workflow checks, automations, SLAs, scheduled checks.
    for (const developer of this.developers.values()) {
      const task = developer.assigned.map((id) => this.workItems.get(id)).find((candidate) => !!candidate && candidate.remaining > 0 && candidate.status === 'In Progress' && !candidate.blockers.some((entry) => entry.hard));
      if (!task) {
        developer.focus = clamp(developer.focus + 2);
        developer.stress = clamp(developer.stress - 1);
        continue;
      }
      const amount = this.progressAmount(task, developer);
      task.remaining = Math.max(0, task.remaining - amount);
      task.history.push(`Day ${this.day}, tick ${this.tick}: ${developer.id} contributed ${amount.toFixed(2)} effort.`);
      const completed = task.remaining === 0;
      if (completed) {
        task.status = 'Review';
        task.history.push(`Day ${this.day}, tick ${this.tick}: implementation reached Review; acceptance/review remains separate.`);
        this.log('work-ready-for-review', `${task.id} implementation is complete; it still needs valid review and acceptance.`);
      }
      progress.push({ itemId: task.id, developerId: developer.id, amount, completed });
      developer.focus = clamp(developer.focus + (task.clarity === 2 ? 1 : -2));
      developer.stress = clamp(developer.stress + (this.loadFor(developer) > developer.capacity ? 2 : -1));
    }

    for (const item of this.workItems.values()) {
      if (item.status === 'Backlog' && item.dependencies.length && item.dependencies.every((id) => this.workItems.get(id)?.status === 'Done')) {
        this.clearBlocker(item.id, 'dependency');
        item.status = 'Ready';
        this.log('dependency-ready', `${item.id} dependencies are complete; the item is Ready.`);
      }
    }

    this.runScheduledAutomation();
    this.advanceServiceDeskClocks();
    return { tick: this.tick, progress, events: this.events.slice(startEventCount), automations: this.automationAudit.slice(startAuditCount) };
  }

  advanceTicks(count: number): TickReport[] {
    const reports: TickReport[] = [];
    for (let index = 0; index < count && this.ticksRemaining > 0; index += 1) reports.push(this.advanceWorkTick());
    return reports;
  }

  finishDay(): { metrics: GameMetrics; unresolved: string[]; events: SimulationEvent[] } {
    if (this.ticksRemaining > 0) this.advanceTicks(this.ticksRemaining);
    this.evaluateDayEnd();
    this.reportShown = true;
    return {
      metrics: { ...this.metrics },
      unresolved: [...this.workItems.values()].filter((item) => item.status !== 'Done' && item.status !== 'Cancelled').map((item) => `${item.id}: ${item.blockers[0]?.message ?? item.status}`),
      events: this.events.filter((event) => event.day === this.day),
    };
  }

  startNextDay(): void {
    if (this.day >= 5) return;
    this.day += 1;
    this.phase = 'Morning Triage';
    this.ticksRemaining = this.ticksPerDay;
    this.minutesRemaining = this.minutesPerDay;
    this.automationRunsToday = 0;
    this.reportShown = false;
    this.lastAutomationSampleSafe = false; this.lastAutomationSampleTested = false;
    this.ruleChain.clear();
    for (const developer of this.developers.values()) developer.interruptionsThisDay = 0;
    this.log('day-start', `Day ${this.day} starts. Work-in-progress and configuration persist.`);
  }

  metricsReport(): GameMetrics { return { ...this.metrics }; }

  serialize(): string {
    return JSON.stringify({
      day: this.day, phase: this.phase, tick: this.tick, ticksPerDay: this.ticksPerDay, ticksRemaining: this.ticksRemaining, minutesRemaining: this.minutesRemaining, metrics: this.metrics,
      developers: [...this.developers.values()].map((developer) => ({ ...developer, access: [...developer.access] })),
      workItems: [...this.workItems.values()],
      documents: [...this.documents.values()].map((page) => ({ ...page, readableBy: [...page.readableBy] })),
      requests: [...this.requests.values()],
      workflow: [...this.workflow.entries()].map(([id, transition]) => [id, { ...transition, roles: [...transition.roles], requiredFields: [...transition.requiredFields] }]),
      sharedWorkflow: [...this.sharedWorkflow.entries()].map(([id, transition]) => [id, { ...transition, roles: [...transition.roles], requiredFields: [...transition.requiredFields] }]),
      requiredFields: [...this.requiredFields], automationAudit: this.automationAudit, events: this.events, eventHistory: this.eventHistory,
      boardColumnStatuses: [...this.boardColumnStatuses], delegated: [...this.delegated],
      approvalTransitionFields: [...this.approvalTransitionFields], workflowIsolated: this.workflowIsolated,
      completedMilestones: [...this.completedMilestones], automationEnabled: this.automationEnabled, automationGuard: this.automationGuard,
      automationBudget: this.automationBudget, automationRunsToday: this.automationRunsToday, lastAutomationSampleSafe: this.lastAutomationSampleSafe, lastAutomationSampleTested: this.lastAutomationSampleTested,
      acceptedRequirements: this.acceptedRequirements, rovoVerifiedValue: this.rovoVerifiedValue, reportShown: this.reportShown,
    });
  }

  restore(serialized: string): void {
    const saved = JSON.parse(serialized) as {
      day: number; phase: CampaignPhase; tick: number; ticksPerDay: number; ticksRemaining: number; minutesRemaining?: number; metrics: GameMetrics;
      developers: Array<Omit<Developer, 'access'> & { access: string[] }>;
      workItems: WorkItem[]; documents: Array<Omit<KnowledgePage, 'readableBy'> & { readableBy: Array<DeveloperId | 'lead'> }>;
      requests: ServiceRequest[]; workflow: Array<[string, Omit<WorkflowTransition, 'roles' | 'requiredFields'> & { roles: string[]; requiredFields: string[] }]>;
      sharedWorkflow?: Array<[string, Omit<WorkflowTransition, 'roles' | 'requiredFields'> & { roles: string[]; requiredFields: string[] }]>;
      requiredFields: string[]; approvalTransitionFields?: string[]; workflowIsolated?: boolean; boardColumnStatuses?: WorkStatus[]; delegated?: DeveloperId[]; automationAudit: AutomationAudit[]; events: SimulationEvent[]; eventHistory: string[];
      completedMilestones: string[]; automationEnabled: boolean; automationGuard: boolean; automationBudget: number;
      automationRunsToday: number; lastAutomationSampleSafe: boolean; lastAutomationSampleTested?: boolean; acceptedRequirements: boolean; rovoVerifiedValue?: boolean; reportShown?: boolean;
    };
    this.day = saved.day; this.phase = saved.phase; this.tick = saved.tick; this.ticksPerDay = saved.ticksPerDay; this.ticksRemaining = saved.ticksRemaining; this.metrics = saved.metrics;
    // Older saves used an independent action-point budget; retain their work-clock position.
    this.minutesRemaining = Math.max(0, Math.min(this.minutesPerDay, saved.minutesRemaining ?? saved.ticksRemaining * 60));
    this.developers.clear(); saved.developers.forEach((developer) => this.developers.set(developer.id, { ...developer, access: new Set(developer.access) }));
    this.workItems.clear(); saved.workItems.forEach((item) => this.workItems.set(item.id, item));
    this.documents.clear(); saved.documents.forEach((page) => this.documents.set(page.id, { ...page, readableBy: new Set(page.readableBy) }));
    this.requests.clear(); saved.requests.forEach((request) => this.requests.set(request.id, request));
    this.workflow.clear(); saved.workflow.forEach(([id, transition]) => this.workflow.set(id, { ...transition, roles: new Set(transition.roles), requiredFields: new Set(transition.requiredFields) }));
    this.sharedWorkflow.clear(); (saved.sharedWorkflow ?? saved.workflow).forEach(([id, transition]) => this.sharedWorkflow.set(id, { ...transition, roles: new Set(transition.roles), requiredFields: new Set(transition.requiredFields) }));
    this.requiredFields.clear(); saved.requiredFields.forEach((field) => this.requiredFields.add(field));
    this.boardColumnStatuses.clear(); (saved.boardColumnStatuses ?? ['Backlog', 'Ready', 'In Progress', 'Review', 'Done']).forEach((status) => this.boardColumnStatuses.add(status));
    this.delegated.clear(); (saved.delegated ?? []).forEach((developerId) => this.delegated.add(developerId));
    this.approvalTransitionFields.clear(); (saved.approvalTransitionFields ?? ['businessValue']).forEach((field) => this.approvalTransitionFields.add(field));
    this.workflowIsolated = saved.workflowIsolated ?? false;
    this.automationAudit.splice(0, Infinity, ...saved.automationAudit); this.events.splice(0, Infinity, ...saved.events); this.eventHistory.splice(0, Infinity, ...saved.eventHistory);
    this.completedMilestones.clear(); saved.completedMilestones.forEach((milestone) => this.completedMilestones.add(milestone));
    this.automationEnabled = saved.automationEnabled; this.automationGuard = saved.automationGuard; this.automationBudget = saved.automationBudget;
    this.automationRunsToday = saved.automationRunsToday; this.lastAutomationSampleSafe = saved.lastAutomationSampleSafe; this.lastAutomationSampleTested = saved.lastAutomationSampleTested ?? saved.lastAutomationSampleSafe; this.acceptedRequirements = saved.acceptedRequirements;
    this.rovoVerifiedValue = saved.rovoVerifiedValue ?? false;
    this.reportShown = saved.reportShown ?? false;
  }

  private isStrongFit(item: WorkItem, developer: Developer): boolean {
    return Object.entries(item.requiredSkills).some(([skill, level]) => (developer.skills[skill as Skill] ?? 0) >= Number(level));
  }

  private progressAmount(item: WorkItem, developer: Developer): number {
    const skillLevels = Object.entries(item.requiredSkills).map(([skill]) => developer.skills[skill as Skill] ?? 0);
    const best = Math.max(0, ...skillLevels);
    const skillModifier = best >= 3 ? 1.25 : best >= 2 ? 1 : 0.75;
    const focusModifier = 0.5 + developer.focus / 200;
    const stressModifier = 1 - developer.stress / 250;
    const loadModifier = this.loadFor(developer) <= developer.capacity ? 1 : this.loadFor(developer) <= developer.capacity * 1.25 ? 0.75 : 0.5;
    const clarityModifier = item.clarity === 2 ? 1 : item.clarity === 1 ? 0.75 : 0.5;
    return Math.max(0.25, Number((skillModifier * focusModifier * stressModifier * loadModifier * clarityModifier).toFixed(2)));
  }

  private loadFor(developer: Developer): number {
    return developer.assigned.map((id) => this.workItems.get(id)).filter((item): item is WorkItem => !!item && item.remaining > 0).reduce((sum, item) => sum + item.remaining, 0);
  }

  private criteriaSatisfied(item: WorkItem): boolean {
    return item.acceptanceCriteria.every((criterion) => item.satisfiedCriteria.includes(criterion));
  }

  private unassign(item: WorkItem, assignee: DeveloperId | 'lead'): void {
    if (assignee === 'lead') return;
    const developer = this.developers.get(assignee);
    if (developer) developer.assigned = developer.assigned.filter((id) => id !== item.id);
  }

  private clearBlocker(itemId: string, code: BlockerCode): void {
    const item = this.workItems.get(itemId);
    if (!item) return;
    item.blockers = item.blockers.filter((entry) => entry.code !== code);
  }

  private addBlocker(itemId: string, value: Blocker): void {
    const item = this.workItems.get(itemId);
    if (item && !hasBlocker(item, value.code)) item.blockers.push(value);
  }

  private spendTime(minutes: number, action: string): boolean {
    if (!this.previewAction(action, minutes).available) return false;
    if (this.phase === 'Morning Triage') this.phase = 'Planning';
    this.minutesRemaining -= minutes;
    this.log('time-spent', `${action} took ${minutes} minutes; the time is ${this.clockLabel}.`);
    // Work and service clocks advance whenever the office clock crosses an hour.
    while (this.ticksRemaining > Math.ceil(this.minutesRemaining / 60)) this.advanceWorkTick(false);
    return true;
  }

  private advanceServiceDeskClocks(): void {
    for (const request of this.requests.values()) {
      if (request.status === 'Resolved' || request.status === 'Closed') continue;
      const previousResponse = request.responseTicksRemaining;
      const previousResolution = request.resolutionTicksRemaining;
      request.responseTicksRemaining = Math.max(0, previousResponse - 1);
      request.resolutionTicksRemaining = Math.max(0, previousResolution - 1);
      if (!request.responded && !request.responseBreached && previousResponse > 0 && request.responseTicksRemaining === 0) {
        request.responseBreached = true;
        this.metrics.morale = clamp(this.metrics.morale - 2);
        this.log('sla-response-breach', `${request.id} missed its response target; resolution is still separate.`, { morale: -2 });
      }
      if (!request.resolutionBreached && previousResolution > 0 && request.resolutionTicksRemaining === 0) {
        request.resolutionBreached = true;
        this.metrics.quality = clamp(this.metrics.quality - 2);
        this.log('sla-resolution-breach', `${request.id} missed its resolution target; a response alone did not resolve the request.`, { quality: -2 });
      }
    }
  }

  private runScheduledAutomation(): void {
    if (!this.automationEnabled) return;
    const matching = [...this.requests.values()].filter((request) => request.category.startsWith('hardware') && request.status !== 'Resolved' && request.status !== 'Closed');
    for (const request of matching) {
      if (this.automationRunsToday >= this.automationBudget) {
        this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: 'Throttled', detail: 'Daily rule execution budget exhausted.' });
        continue;
      }
      this.automationRunsToday += 1;
      const pair = `AUTO-LP6:${request.id}`;
      if (this.ruleChain.has(pair)) {
        this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: 'Loop prevented', detail: 'Repeated rule/item pair detected in this tick.' });
        continue;
      }
      this.ruleChain.add(pair);
      if (this.automationGuard && request.status === 'Waiting') {
        this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: 'No action', detail: 'Guard condition did not match; request is already Waiting.' });
        continue;
      }
      request.status = 'Waiting';
      request.customerMessages.push('Your laptop request is waiting for approval.');
      this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: 'Succeeded', detail: 'Confirmation sent and request moved to Waiting.' });
      if (this.automationRunsToday >= this.automationBudget) {
        this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: 'Throttled', detail: 'The status change retriggered the rule, but the daily budget is exhausted.' });
      } else {
        this.automationRunsToday += 1;
        this.logAudit({ tick: this.tick, ruleId: 'AUTO-LP6', itemId: request.id, result: this.automationGuard ? 'No action' : 'Loop prevented', detail: this.automationGuard ? 'Retrigger stopped by guard: status is already Waiting.' : 'Repeated rule/item pair detected after action changed the watched status.' });
      }
    }
  }

  private evaluateDayEnd(): void {
    if (this.phase === 'End of Day') return;
    this.phase = 'End of Day';
    const before = { ...this.metrics };
    const done = [...this.workItems.values()].filter((item) => item.status === 'Done');
    const acceptedEffort = done.reduce((sum, item) => sum + item.estimate, 0);
    const delta = Math.min(20, acceptedEffort * 2);
    this.metrics.delivery = clamp(this.metrics.delivery + delta);
    const unresolvedHighRisk = [...this.workItems.values()].filter((item) => item.priority === 3 && item.status !== 'Done').length;
    if (unresolvedHighRisk > 0) this.metrics.morale = clamp(this.metrics.morale - Math.min(6, unresolvedHighRisk));
    for (const developer of this.developers.values()) {
      if (developer.interruptionsThisDay > 1) developer.focus = clamp(developer.focus - (developer.interruptionsThisDay - 1) * 3);
      developer.stress = clamp(developer.stress - (developer.assigned.length === 0 ? 2 : 0));
    }
    this.log('day-evaluation', `Day ${this.day}: ${done.length} work item(s) accepted; delivery +${delta}.`, {
      delivery: this.metrics.delivery - before.delivery,
      quality: this.metrics.quality - before.quality,
      morale: this.metrics.morale - before.morale,
      processDebt: this.metrics.processDebt - before.processDebt,
    });
  }

  private logAudit(entry: AutomationAudit): void {
    this.automationAudit.push(entry);
  }

  private log(kind: string, message: string, delta?: SimulationEvent['delta']): void {
    const event: SimulationEvent = { tick: this.tick, day: this.day, kind, message, delta };
    this.events.push(event);
    this.eventHistory.push(`[Day ${this.day}, tick ${this.tick}] ${kind}: ${message}`);
  }
}
