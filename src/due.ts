import { nextStep, readApplications } from './core/applications.ts';

/** The count on the Applications tab. */
export function showDue(raw: unknown) {
  const due = readApplications(raw).filter((a) => nextStep(a).soon).length;
  const badge = document.getElementById('due')!;
  badge.textContent = String(due);
  badge.title = `${due} due within 48 hours`;
  badge.hidden = !due;
}
