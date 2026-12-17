import type { DeveloperId, GameplaySimulation, WorkItem } from './GameplaySimulation';

/** Read-only, deterministic advice grounded in the live project and each developer's specialty. */
export function getWorkerAdvice(simulation: GameplaySimulation, developerId: DeveloperId, task: WorkItem): string {
  const lines: Record<DeveloperId, Record<string, string>> = {
    mina: {
      requirements: 'Start with LP-1: find the current employee equipment guide, link it, then confirm the four request fields.',
      documentation: 'For routing, compare the page owner and audience. Link Employee Equipment Requests to LP-3 and check my access.',
      permission: 'The Ready → In Progress edge needs a developer role. Check its shared impact before changing it.',
      'required-field': 'Business Value is dashboard baggage here. Keep the actual approval and remove only the redundant field.',
      'automation-loop': 'A status update can trigger itself. Add a guard, then dry-run before enabling the rule.',
      dependency: 'Check the dependencies first. The integration cannot use a form or queue mapping that does not exist yet.',
      access: 'A link is not access. Make sure the person doing the work can open the source.',
      review: 'A reproducible test result is useful; guessing at the edge case is not.',
    },
    jules: {
      requirements: 'The form needs employee, department, laptop type and justification. Confirm LP-1 against the current guide.',
      documentation: 'Use the current employee guide, not the contractor checklist or the 2022 page.',
      permission: 'The start button is restricted. Clone the shared scheme before changing developer permissions, or ask the admin.',
      'required-field': 'We already ask the employee for justification. The extra Business Value field is not helping the form.',
      'automation-loop': 'Test with a small sample. A status-change rule should not keep changing the same status.',
      dependency: 'Please finish the prerequisite before handing me another version of the form.',
      access: 'I need access to the actual linked source, not a screenshot of a search result.',
      review: 'Check the invalid-request path as well as the happy path before calling the form done.',
    },
    ash: {
      requirements: 'Write testable acceptance criteria first: the four required fields and a current linked guide.',
      documentation: 'Check owner, date, audience and access. A document title alone is not evidence.',
      permission: 'Inspect the directed transition and its role. A visible button does not mean I can execute it.',
      'required-field': 'Remove the redundant field, not the approval requirement or the test plan.',
      'automation-loop': 'Run a dry test and read the audit. Guard the watched status against repeated updates.',
      dependency: 'QA follows the form, routing and approval work. Check all three dependencies before starting LP-5.',
      access: 'Grant only the required page access; verify the assignee can read it before handing over the task.',
      review: 'We need both the normal request and the rejected/invalid path documented before QA is complete.',
    },
  };
  const unmet = task.dependencies.find((id) => simulation.workItems.get(id)?.status !== 'Done');
  if (unmet === 'LP-1') return `${task.id} needs LP-1 first. ${lines[developerId].requirements}`;
  if (unmet) return `${task.id} is waiting on ${unmet}. ${lines[developerId].dependency}`;
  const issue = task.blockers.find((entry) => entry.hard) ?? task.blockers[0];
  if (issue) return `${task.id}: ${lines[developerId][issue.code] ?? issue.message}`;
  if (task.status === 'Review') return `${task.id} is in Review. Record evidence for every acceptance criterion before moving it to Done.`;
  if (task.status === 'In Progress') return `${task.id} has ${task.remaining.toFixed(1)} estimated hours of work left. Advance time; inspections do not consume time.`;
  if (!task.assignee) return `${task.id} has no assignee. Match its skills and remaining estimated hours to an available developer before starting it.`;
  return `${task.id} is ${task.status}. Check its owner, source access and valid transition before advancing work.`;
}
