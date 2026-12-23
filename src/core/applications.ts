import { instant, show } from './dates.ts';

export const STATUSES = {
  filled: 'Not submitted yet',
  submitted: 'Submitted, fee not paid',
  paid: 'Fee paid',
  admit: 'Admit card ready',
  done: 'Finished',
} as const;
export type Status = keyof typeof STATUSES;
/** The same stages, named as things you have done. */
export const STAGES: Record<Status, string> = { filled: 'Filled', submitted: 'Submitted', paid: 'Fee paid', admit: 'Admit card', done: 'Finished' };
export interface Application {
  id: string; post: string; organization: string; url: string; deadline: string;
  status: Status; userId: string; payBy: string; examDate: string; notes: string;
}
export const emptyApplication = (id: string): Application => ({
  id, post: '', organization: '', url: '', deadline: '', status: 'filled', userId: '', payBy: '', examDate: '', notes: '',
});
export function readApplications(raw: unknown): Application[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((a) => typeof a?.id === 'string').map((a) => {
    const out = emptyApplication(a.id) as unknown as Record<string, string>;
    for (const key of Object.keys(out)) if (typeof a[key] === 'string') out[key] = a[key];
    if (!(out.status in STATUSES)) out.status = 'filled';
    // Links are opened from the tracker, so only web addresses are kept.
    if (!/^https?:\/\//.test(out.url)) out.url = '';
    return out as unknown as Application;
  });
}

export interface Step { text: string; due: Date | null; late: boolean; soon: boolean }
const HOUR = 3600_000;
/** What to do next for an application, and by when. */
export function nextStep(a: Application, now = new Date()): Step {
  const step = (when: string, todo: string, missed: string, none: string): Step => {
    const due = when ? instant(when) : null;
    if (!due || Number.isNaN(due.getTime())) return { text: none, due: null, late: false, soon: false };
    const left = due.getTime() - now.getTime();
    return { text: `${left < 0 ? missed : todo} ${show(when)}`, due, late: left < 0, soon: left >= 0 && left <= 48 * HOUR };
  };
  switch (a.status) {
    case 'filled': return step(a.deadline, 'Submit by', 'Closed on', 'Submit the form');
    case 'submitted': return step(a.payBy, 'Pay the fee by', 'Payment was due', 'Pay the fee');
    case 'paid': return step(a.examDate, 'Get your admit card before the exam on', 'The exam was on', 'Wait for the admit card notice');
    case 'admit': return step(a.examDate, 'Exam on', 'The exam was on', 'Add the exam date');
    case 'done': return { text: 'Nothing left to do', due: null, late: false, soon: false };
  }
}
export function bySoonest(list: Application[], now = new Date()): Application[] {
  const rank = (a: Application) => {
    const s = nextStep(a, now);
    return a.status === 'done' ? 9e15 : s.late ? 8e15 : (s.due?.getTime() ?? 7e15);
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}
