export type EmployeeId = 'mina' | 'jules' | 'ash';

export class CampaignState {
  delivery = 0;
  quality = 78;
  morale = 72;
  processDebt = 18;
  day = 1;
  time = 3;
  docsVerified = false;
  workflowFixed = false;
  requestsTriaged = false;
  automationSafe = false;
  rovoVerified = false;
  delegated = new Set<EmployeeId>();
  reportShown = false;

  reset(): void {
    this.delivery = 0; this.quality = 78; this.morale = 72; this.processDebt = 18;
    this.day = 1; this.time = 3; this.docsVerified = false; this.workflowFixed = false;
    this.requestsTriaged = false; this.automationSafe = false; this.rovoVerified = false;
    this.delegated.clear(); this.reportShown = false;
  }

  progressDay(): void {
    this.time = 0;
    for (const employee of this.delegated) {
      if (employee === 'mina' && this.workflowFixed && this.docsVerified) this.delivery += 32;
      else if (employee === 'jules' && this.docsVerified) this.delivery += 28;
      else if (employee === 'ash' && this.workflowFixed) this.delivery += 22;
      else { this.delivery += 8; this.quality -= 5; this.processDebt += 6; }
    }
    if (this.requestsTriaged) { this.quality += 8; this.processDebt -= 4; }
    if (this.automationSafe) { this.delivery += 12; this.processDebt -= 4; }
    if (this.rovoVerified) this.delivery += 8;
    this.delivery = Math.min(100, this.delivery);
    this.quality = Math.max(0, Math.min(100, this.quality));
    this.morale = Math.max(0, Math.min(100, this.morale + (this.delegated.size > 2 ? -14 : 4)));
    this.processDebt = Math.max(0, Math.min(100, this.processDebt));
  }
}

export const campaign = new CampaignState();
