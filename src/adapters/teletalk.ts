import { Filler, isControl, isVisible, labelOf, type Control, type Issue } from '../core/fill.ts';
import { normalize } from '../core/match.ts';
import { isBangla, isGpa, type Address, type Answers, type Job, type Level, type Profile } from '../profile/schema.ts';

export interface Report { filled: number; issues: Issue[]; questions: number }

export function findForm(): HTMLFormElement | null {
  return document.querySelector<HTMLInputElement>('form [name="father"], form [name="ssc_exam"]')?.form ?? null;
}

/** Left to the person: proof they are human, and their own declaration. */
const PERSONAL = ['captcha', 'agree'];

export async function fill(form: HTMLFormElement, profile: Profile, answers: Answers): Promise<Report> {
  const f = new Filler(form);
  await personal(f, profile);
  await addresses(f, profile);
  for (const level of ['ssc', 'hsc', 'gra', 'mas'] as const) await education(f, form, level, profile);
  await jobs(f, form, profile.jobs);
  await questions(f, form, answers);

  const reported = new Set(f.issues.map((i) => i.el));
  for (const el of form.elements) {
    if (!isControl(el) || !el.name || el.type === 'hidden' || PERSONAL.includes(el.name)) continue;
    if (el.required && !el.disabled && !el.value && isVisible(el) && !reported.has(el)) f.issue(el, 'Still empty');
  }
  return { filled: f.filled.size, issues: f.issues, questions: questionGroups(form).length };
}

async function personal(f: Filler, { personal: p }: Profile) {
  f.text(f.find('name'), p.name);
  f.text(f.find('father'), p.father);
  f.text(f.find('mother'), p.mother);
  for (const [name, value] of [['name_bn', p.nameBn], ['father_bn', p.fatherBn], ['mother_bn', p.motherBn]]) {
    const el = f.find(name);
    // The page answers non-Bangla text with a blocking alert.
    if (el && !isBangla(value)) f.issue(el, 'Your profile has non-Bangla text here');
    else f.text(el, value);
  }
  f.text(f.find('dob'), p.dob);
  await f.select(f.find('nationality'), p.nationality);
  await f.select(f.find('religion'), p.religion);
  await f.select(f.find('gender'), p.gender);
  for (const [name, has, number] of [['nid', p.hasNid, p.nid], ['breg', p.hasBreg, p.breg], ['passport', p.hasPassport, p.passport]]) {
    const choice = f.find(name);
    await f.select(choice, has);
    if (choice && has === 'Yes') f.text(f.find(`${name}_no`), number, `${labelOf(choice)} number`);
  }
  await f.select(f.find('marital_status'), p.marital);
  f.text(f.find('spouse_name'), p.spouse);
  f.text(f.find('mobile'), p.mobile);
  f.text(f.find('confirm_mobile'), p.mobile);
  f.text(f.find('email'), p.email);
  await f.select(f.find('quota'), p.quota);
  f.text(f.find('quota_details'), p.quotaDetails);
  await f.select(f.find('is_dictation_required'), p.dictation);
  await f.select(f.find('dep_status'), p.depStatus);
}

async function addresses(f: Filler, p: Profile) {
  // "Same as present" locks the permanent fields and raises alerts, so both are filled in full instead.
  f.toggle(f.find('same_as_present'), false);
  const one = async (prefix: string, a: Address) => {
    f.text(f.find(`${prefix}_careof`), a.careOf);
    f.text(f.find(`${prefix}_village`), a.village);
    await f.select(f.find(`${prefix}_district`), a.district);
    await f.select(f.find(`${prefix}_upazila`), a.upazila);
    f.text(f.find(`${prefix}_post`), a.post);
    f.text(f.find(`${prefix}_postcode`), a.postcode);
  };
  await one('present', p.present);
  await one('permanent', p.permanentSame ? p.present : p.permanent);
}

async function education(f: Filler, form: HTMLFormElement, level: Level, profile: Profile) {
  const e = profile[level];
  if (!e.enabled || !e.exam) return;
  // Results the site already verified with the education board are left alone.
  if (form.querySelector<HTMLInputElement>(`[name="${level}_verified"]`)?.value === '1') return;
  f.toggle(f.find(`if_applicable_${level}`), true);
  const school = level === 'ssc' || level === 'hsc';
  const subject = `${level}_${school ? 'group' : 'subject'}`;
  const place = `${level}_${school ? 'board' : 'institute'}`;
  await f.select(f.find(`${level}_exam`), e.exam);
  await f.select(f.find(subject), e.subject, () => f.find(`${subject}_other`));
  await f.select(f.find(place), e.place, () => f.find(`${place}_other`));
  f.text(f.find(`${level}_roll`), e.roll);
  await f.select(f.find(`${level}_result_type`), e.resultType);
  if (isGpa(e.resultType)) f.text(f.find(`${level}_result`), e.result, 'GPA');
  await f.select(f.find(`${level}_year`), e.year);
  await f.select(f.find(`${level}_duration`), e.duration);
}

function today(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

async function jobs(f: Filler, form: HTMLFormElement, list: Job[]) {
  if (!list.length || !form.querySelector('.jobExpTemplate')) return;
  f.toggle(f.find('if_applicable_exp'), true);
  const rows = () => [...form.querySelectorAll<HTMLElement>('.jobExpTemplate')];
  const add = form.querySelector<HTMLElement>('#addNewJob');
  while (add && rows().length < list.length) {
    const before = rows().length;
    add.click();
    if (rows().length === before) break;
  }
  // The form only offers "currently working" on the first job.
  const sorted = [...list].sort((a, b) => Number(b.current) - Number(a.current) || b.end.localeCompare(a.end));
  const all = rows();
  for (const [i, job] of sorted.entries()) {
    const row = all[i];
    if (!row) {
      f.issue(all[0], `This form has no room for ${job.organization || 'another job'}`, 'Job experience');
      continue;
    }
    const get = (cls: string) => row.querySelector<Control>(`.${cls}`);
    await f.select(get('employment_type'), job.type);
    f.text(get('organization'), job.organization);
    f.text(get('designation'), job.designation);
    f.text(get('office_address'), job.address);
    f.text(get('job_start_date'), job.start);
    f.toggle(get('currently_working'), job.current);
    f.text(get('job_end_date'), job.current ? today() : job.end);
    f.text(get('last_salary'), job.salary);
    f.text(get('job_description'), job.description);
  }
}

interface Question { text: string; controls: [part: string, el: Control][] }
function questionGroups(form: HTMLFormElement): Question[] {
  return [...form.querySelectorAll<HTMLElement>('.other_exp')].map((group) => ({
    text: (group.querySelector('label')?.textContent ?? '').replace(/^\s*\d+\s*[).]\s*/, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim(),
    controls: [...group.querySelectorAll('input:not([type="hidden"]), select, textarea')]
      .filter(isControl)
      .map((el): [string, Control] => [el.name.match(/\[([^\]]+)\]$/)?.[1] ?? el.name, el]),
  })).filter((q) => q.text && q.controls.length);
}
async function questions(f: Filler, form: HTMLFormElement, answers: Answers) {
  const saved = new Map(Object.entries(answers).map(([q, parts]) => [normalize(q), parts]));
  for (const { text, controls } of questionGroups(form)) {
    const parts = saved.get(normalize(text));
    if (parts) for (const [part, el] of controls) await f.select(el, parts[part] ?? '');
  }
}
/** Reads the extra questions the person has answered on the page, to reuse on the next form. */
export function readQuestions(form: HTMLFormElement): Answers {
  const out: Answers = {};
  for (const { text, controls } of questionGroups(form)) {
    const parts: Record<string, string> = {};
    for (const [part, el] of controls) {
      if (!el.value || !isVisible(el)) continue;
      parts[part] = el instanceof HTMLSelectElement ? el.selectedOptions[0].text.trim() : el.value;
    }
    if (Object.keys(parts).length) out[text] = parts;
  }
  return out;
}
