import type { Post } from '../core/eligibility.ts';
import { Checker, Filler, isControl, isVisible, labelOf, type Control, type Issue } from '../core/fill.ts';
import { TELETALK, type ImageKind, type Size } from '../core/image.ts';
import type { Kind } from '../core/documents.ts';
import { normalize } from '../core/match.ts';
import { isBangla, isGpa, type Address, type Answers, type Job, type Level, type Profile } from '../profile/schema.ts';

export interface Report { filled: number; kept: number; issues: Issue[]; questions: number }

export function findForm(): HTMLFormElement | null {
  return document.querySelector<HTMLInputElement>('form [name="father"], form [name="ssc_exam"]')?.form ?? null;
}

/** Left to the person: proof they are human, and their own declaration. */
const PERSONAL = ['captcha', 'agree'];

export const fill = (form: HTMLFormElement, profile: Profile, answers: Answers, replace = false) => walk(new Filler(form, replace), form, profile, answers);
/** Compares the form with the profile without changing anything. */
export const review = (form: HTMLFormElement, profile: Profile, answers: Answers) => walk(new Checker(form), form, profile, answers);

async function walk(f: Filler, form: HTMLFormElement, profile: Profile, answers: Answers): Promise<Report> {
  await personal(f, profile);
  await addresses(f, profile);
  for (const level of ['ssc', 'hsc', 'gra', 'mas'] as const) await education(f, form, level, profile);
  await jobs(f, form, profile.jobs);
  await questions(f, form, answers);

  const reported = new Set(f.issues.map((i) => i.el));
  for (const el of form.elements) {
    if (!isControl(el) || !el.name || el.type === 'hidden' || PERSONAL.includes(el.name)) continue;
    if (el.disabled || !isVisible(el) || reported.has(el)) continue;
    if (el.required && !el.value) f.issue(el, 'Still empty');
    else if (f.reviewing && !el.validity.valid) f.issue(el, el.validationMessage);
  }
  return { filled: f.filled.size, kept: f.kept, issues: f.issues, questions: questionGroups(form).length };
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
  if (!f.reviewing) f.toggle(f.find('same_as_present'), false);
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
  await f.select(f.find(subject), e.subject, () => f.find(`${subject}_other`), `This post doesn’t offer "${e.subject}", so you may not be eligible. Check the circular.`);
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
  while (add && !f.reviewing && rows().length < list.length) {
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
    f.text(get('job_start_date'), job.start, 'Job start date');
    f.toggle(get('currently_working'), job.current);
    // For a current job the page sets and locks the end date itself.
    if (!job.current) f.text(get('job_end_date'), job.end, 'Job end date');
    else if (!f.reviewing) f.text(get('job_end_date'), today(), 'Job end date');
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

/** Reads the post's own rules, which the page keeps in an inline script. */
export function readPost(form: HTMLFormElement): Post | null {
  const scripts = [...document.scripts].filter((s) => !s.src).map((s) => s.text);
  const variable = (name: string): any => {
    const pattern = new RegExp(`\\b${name}\\s*=\\s*([\\[{].*?[\\]}])\\s*;\\s*(?:\\n|$)`, 's');
    for (const text of scripts) {
      const found = text.match(pattern);
      if (found) try { return JSON.parse(found[1]); } catch { /* Not plain data, so not usable. */ }
    }
  };
  const info = variable('postInfo');
  if (!info || typeof info !== 'object') return null;
  const hidden = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? '';
  const date = (value: unknown) => (/^\d{4}-\d\d-\d\d/.test(String(value)) ? String(value).slice(0, 10) : '');
  const codes = (value: unknown) => String(value ?? '').split(',').map((c) => c.trim()).filter(Boolean).map(Number);
  const thanas: { thana_code: number; thana: string }[] = variable('upazilaThanaList') ?? [];
  const upazilas = (value: unknown) => {
    const wanted = codes(value);
    return thanas.filter((t) => wanted.includes(Number(t.thana_code))).map((t) => t.thana);
  };
  const limited = info.allowed_div_list || info.allowed_dist_list || info.disallowed_dist_list;
  const districts: { dist_name: string }[] | undefined = limited && variable('permDistrictList');
  const allowed = upazilas(info.allowed_upazila_list);
  const heading = [...document.querySelectorAll('.org-details h1, .org-details h3')].map((el) => el.textContent?.trim()).find(Boolean);
  const short = String(info.short_name ?? '');
  return {
    code: String(info.post_code ?? hidden('post_code')),
    name: String(info.post_name ?? hidden('post_name')),
    organization: heading ? (short ? `${heading} (${short})` : heading) : short,
    reference: String(info.ad_ref_no ?? ''),
    closes: String(info.app_end_time ?? '').replace(' ', 'T').slice(0, 16),
    minAge: Number(info.min_age) || 0, maxAge: Number(info.max_age) || 0,
    quotaAge: Number(info.quota_age) || 0, departmentAge: Number(info.dept_age) || 0,
    ageOn: date(info.age_calculate_date), ageOnRelaxed: date(info.age_calculate_date_covid),
    required: ['jsc', 'ssc', 'hsc', 'gra', 'mas', 'mph', 'phd'].filter((l) => Number(info[`${l}_active`]) === 1 && Number(info[`${l}_required`]) === 1),
    experienceRequired: Number(info.job_exp_required) === 1, experienceYears: Number(info.min_job_exp_year) || 0,
    districts: districts ? districts.map((d) => d.dist_name) : null,
    upazilas: allowed.length ? allowed : null, blockedUpazilas: upazilas(info.disallowed_upazila_list),
    extraRules: (variable('postEdu') ?? []).length > 0,
  };
}

export interface Upload { input: HTMLInputElement; kind: ImageKind; size: Size }
/** Photo and signature uploads, with the size written beside them if there is one. */
export function findUploads(): Upload[] {
  const found: Upload[] = [];
  for (const input of document.querySelectorAll<HTMLInputElement>('input[type="file"]')) {
    const area = input.closest('.form-group, tr, fieldset, .row') ?? input.parentElement ?? input;
    const own = `${input.name} ${input.id} ${input.labels?.[0]?.textContent ?? ''}`;
    const kindOf = (text: string): ImageKind | null =>
      /sign|স্বাক্ষর/i.test(text) ? 'signature' : /photo|image|picture|ছবি/i.test(text) ? 'photo' : null;
    const kind = kindOf(own) ?? kindOf(area.textContent ?? '');
    if (!kind || found.some((u) => u.kind === kind)) continue;
    const text = area.querySelectorAll('input[type="file"]').length === 1 ? (area.textContent ?? '') : '';
    const pixels = text.match(/(\d{2,4})\s*(?:px|pixels?)?\s*[x×*]\s*(\d{2,4})/i);
    const kb = text.match(/(\d{2,4})\s*kb/i);
    const size = { ...TELETALK[kind] };
    if (pixels) [size.width, size.height] = [Number(pixels[1]), Number(pixels[2])];
    if (kb) size.maxKb = Number(kb[1]);
    found.push({ input, kind, size });
  }
  return found;
}
/** Teletalk shows the User ID once, on the page after submitting. */
export function findUserId(): string {
  return document.body.innerText.match(/User\s*ID\s*[:\-–]\s*([A-Z0-9]{6,12})\b/)?.[1] ?? '';
}

/** `fields` is set when the file comes from a button that posts hidden values, such as the unpaid applicant's copy. */
export interface Link { kind: Kind; url: string; fields?: string }
/** Applicant's copies and admit cards a page links to or shows. Links without ".pdf" are only guesses, so the file itself is checked later. */
export function findDocuments(page: Document, base: string): Link[] {
  const found: Link[] = [];
  const add = (address: string | null | undefined, text: string, fields?: string) => {
    if (!address) return;
    let url: URL;
    try { url = new URL(address, base); } catch { return; }
    if (url.hostname !== location.hostname || !/^https?:$/.test(url.protocol)) return;
    const about = `${text} ${url.pathname}`;
    const pdf = /\.pdf$/i.test(url.pathname);
    // A bare "applicantcopy.php" is the login page, not a file.
    if (/instruction|নির্দেশ/i.test(about) || (!pdf && !url.search && !fields)) return;
    const kind: Kind | null = /applicant.{0,3}\s*copy/i.test(about) ? 'copy' : /admit\s*card/i.test(about) ? 'admit' : null;
    if (kind && !found.some((f) => f.kind === kind)) found.push({ kind, url: url.href, ...(fields && { fields }) });
  };
  for (const a of page.querySelectorAll('a[href]')) add(a.getAttribute('href'), a.textContent ?? '');
  for (const el of page.querySelectorAll<HTMLElement>('button, input[type="submit"], input[type="button"], a[onclick]')) {
    const text = `${el.textContent ?? ''} ${el.getAttribute('value') ?? ''}`;
    add(el.getAttribute('onclick')?.match(/['"]([^'"]+\.(?:pdf|php)[^'"]*)['"]/i)?.[1], text);
    const form = (el as HTMLButtonElement).form;
    if (!form || el.getAttribute('type') === 'button') continue;
    // Never repeat a form a person has to fill in, such as a login.
    const inputs = [...form.elements].filter((e) => e.matches('input:not([type="submit"], [type="button"]), select, textarea'));
    if (!inputs.length || inputs.some((e) => (e as HTMLInputElement).type !== 'hidden')) continue;
    const fields = new URLSearchParams(inputs.map((e) => [(e as HTMLInputElement).name, (e as HTMLInputElement).value]));
    if (el.getAttribute('name')) fields.append(el.getAttribute('name')!, el.getAttribute('value') ?? '');
    const target = form.getAttribute('action') || base;
    if (form.method === 'post') add(target, text, fields.toString());
    else add(`${target.split('?')[0]}?${fields}`, text);
  }
  for (const el of page.querySelectorAll('iframe[src], embed[src], object[data]')) add(el.getAttribute('src') ?? el.getAttribute('data'), new URL(base).pathname);
  return found;
}
/**
 * The circular an application belongs to. A site can have several open at once, so the reference must match,
 * unless the page only has one.
 */
export function circularOn(page: Document, base: string, reference: string): Link | undefined {
  const found = new Map<string, string>();
  for (const a of page.querySelectorAll('a[href]')) {
    let url: URL;
    try { url = new URL(a.getAttribute('href')!, base); } catch { continue; }
    if (url.hostname !== location.hostname || !/^https?:$/.test(url.protocol) || !/\.pdf$/i.test(url.pathname)) continue;
    const text = a.closest('li, tr, .form-group')?.textContent ?? a.textContent ?? '';
    if (/instruction|নির্দেশ/i.test(`${text} ${url.pathname}`)) continue;
    if (a.closest('#circulars') || /advert|circular|বিজ্ঞপ্তি/i.test(`${text} ${url.pathname}`)) found.set(url.href, text);
  }
  const all = [...found];
  const wanted = normalize(reference);
  const url = (wanted && all.find(([, text]) => normalize(text).includes(wanted))?.[0]) || (all.length === 1 ? all[0][0] : '');
  return url ? { kind: 'circular', url } : undefined;
}
/** Looks in the site's list of open circulars, then on its home page. */
export async function findCircular(reference: string): Promise<Link | undefined> {
  for (const path of ['./circulars.php', './']) {
    const response = await fetch(new URL(path, location.href), { credentials: 'same-origin' });
    if (!response.ok) continue;
    const link = circularOn(new DOMParser().parseFromString(await response.text(), 'text/html'), response.url, reference);
    if (link) return link;
  }
}
