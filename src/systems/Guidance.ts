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
  if (game.minutesRemaining <= 0) return { target: 'pause', objective: 'End the workday', detail: 'Press Esc to file the report and start the next day. Progress carries over.' };
  if (requirements && requirements.status !== 'Done') {
    return { target: 'wiki', objective: requirements.linkedDocuments.includes('DOC-CURRENT') ? 'Confirm portal requirements' : 'Find the current employee guide', detail: 'Open ConFlooence from the work portal (P) or use its office terminal. The guide resolves LP-1.' };
  }
  if (form?.blockers.some((b) => b.code === 'permission')) return { target: 'board', objective: 'Fix the blocked start transition', detail: 'Open Jirrational from the work portal (P) or board (B), then inspect Workflow.' };
  if (approval?.blockers.some((b) => b.code === 'required-field')) return { target: 'board', objective: 'Remove the redundant workflow field', detail: 'Open Jirrational → Workflow in the portal (P) or board (B). Employee justification remains required.' };
  if (form && !form.assignee && form.status !== 'Done') return { target: 'jules', objective: 'Assign the form to Jules', detail: 'Talk to Jules at the middle-left desk; assigning work takes 15 minutes.' };
  if (form?.assignee === 'jules' && form.status === 'Ready') return { target: 'jules', objective: 'Start the form task', detail: 'Talk to Jules and choose Start; developers work during ticks.' };
  if (routing && !routing.linkedDocuments.includes('DOC-CURRENT')) return { target: 'wiki', objective: 'Link the routing guide', detail: 'Link the current employee guide to LP-3 in ConFlooence (portal P).'};
  if (routing && !routing.assignee && !game.documents.get('DOC-CURRENT')?.readableBy.has('mina')) return { target: 'wiki', objective: 'Grant Mina guide access', detail: 'Grant Mina access to the current guide in ConFlooence (portal P) before assignment.' };
  if (routing && !routing.assignee && routing.status !== 'Done') return { target: 'mina', objective: 'Assign routing to Mina', detail: 'Mina needs access to the linked guide before assignment.' };
  if (routing?.assignee && routing.status === 'Ready') return { target: 'mina', objective: 'Start the routing task', detail: 'Speak to the owner and start LP-3.' };
  if (approval && !approval.assignee && approval.status !== 'Done') return { target: 'ash', objective: 'Assign approval work to Ash', detail: 'Talk to Ash at the lower-left desk.' };
  if (approval?.assignee && approval.status === 'Ready') return { target: 'ash', objective: 'Start the approval task', detail: 'Speak to the owner and start LP-4.' };
  if (!game.automationSafe) return { target: 'automation', objective: 'Test the confirmation rule', detail: 'Open AutoMAYhem in the work portal (P), add a guard and dry-run before enabling.' };
  const review = [form, routing, approval, game.workItems.get('LP-5')].find((item) => item?.status === 'Review');
  if (review) return { target: review.assignee === 'mina' ? 'mina' : review.assignee === 'jules' ? 'jules' : 'ash', objective: `Review ${review.id}`, detail: 'Speak to the owner to review and accept the completed work.' };
  const qa = game.workItems.get('LP-5');
  if (qa && ['LP-2', 'LP-3', 'LP-4'].every((id) => game.workItems.get(id)?.status === 'Done') && qa.status !== 'Done') return { target: 'ash', objective: qa.assignee ? 'Start QA with Ash' : 'Assign QA to Ash', detail: 'Visit Ash to start testing the request lifecycle.' };
  if (!game.rovoVerified) return { target: 'rovo', objective: 'Verify RovoLution’s source', detail: 'Open RovoLution from the work portal (P) and check its answer against the current guide.' };
  if (['LP-1', 'LP-2', 'LP-3', 'LP-4', 'LP-5', 'LP-6'].every((id) => game.workItems.get(id)?.status === 'Done')) return { target: 'pause', objective: 'File the day report', detail: 'The portal work is complete. Press Esc to advance the day and review the result.' };
  return { target: 'board', objective: 'Review work on the board', detail: 'Check task status and blockers, then advance time from Pause.' };
}
