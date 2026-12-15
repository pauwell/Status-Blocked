import type { GameplaySimulation } from './GameplaySimulation';

export type GuidanceTarget = 'board' | 'wiki' | 'jules' | 'mina' | 'ash' | 'automation' | 'desk' | 'rovo' | 'pause';
export interface Guidance { target: GuidanceTarget; objective: string; detail: string; }

/** Derive a suggested next step from live state; never changes the campaign. */
export function nextStep(game: GameplaySimulation): Guidance {
  const requirements = game.workItems.get('LP-1');
  const form = game.workItems.get('LP-2');
  const routing = game.workItems.get('LP-3');
  const approval = game.workItems.get('LP-4');
  if (game.phase === 'End of Day') return { target: 'pause', objective: 'Review the day', detail: 'Open the day report from Pause to continue.' };
  if (game.time <= 0) return { target: 'pause', objective: 'No action points left', detail: 'Press Esc and end the workday. Progress carries over.' };
  if (requirements && requirements.status !== 'Done') {
    return { target: 'wiki', objective: requirements.linkedDocuments.includes('DOC-CURRENT') ? 'Confirm portal requirements' : 'Find the current employee guide', detail: 'ConFlooence is the upper-right monitor. The guide resolves LP-1.' };
  }
  if (form?.blockers.some((b) => b.code === 'permission')) return { target: 'board', objective: 'Fix the blocked start transition', detail: 'Open the board, then Workflow; inspect the shared scheme.' };
  if (approval?.blockers.some((b) => b.code === 'required-field')) return { target: 'board', objective: 'Remove the redundant workflow field', detail: 'Open Board → Workflow. Employee justification remains required.' };
  if (form && !form.assignee && form.status !== 'Done') return { target: 'jules', objective: 'Assign the form to Jules', detail: 'Talk to Jules at the middle-left desk; assignment costs 1 AP.' };
  if (form?.assignee === 'jules' && form.status === 'Ready') return { target: 'jules', objective: 'Start the form task', detail: 'Talk to Jules and choose Start; developers work during ticks.' };
  if (routing && !routing.linkedDocuments.includes('DOC-CURRENT')) return { target: 'wiki', objective: 'Link the routing guide', detail: 'Link the current employee guide to LP-3 in ConFlooence.' };
  if (routing && !routing.assignee && !game.documents.get('DOC-CURRENT')?.readableBy.has('mina')) return { target: 'wiki', objective: 'Grant Mina guide access', detail: 'Grant Mina access to the current guide in ConFlooence before assignment.' };
  if (routing && !routing.assignee && routing.status !== 'Done') return { target: 'mina', objective: 'Assign routing to Mina', detail: 'Mina needs access to the linked guide before assignment.' };
  if (approval && !approval.assignee && approval.status !== 'Done') return { target: 'ash', objective: 'Assign approval work to Ash', detail: 'Talk to Ash at the lower-left desk.' };
  if (!game.automationSafe) return { target: 'automation', objective: 'Test the confirmation rule', detail: 'Add a guard and dry-run the automation before enabling it.' };
  return { target: 'board', objective: 'Review work on the board', detail: 'Check task status and blockers, then advance work from Pause.' };
}
