import { readApplications } from '../core/applications.ts';
import { allDocuments, fromDataUrl, removeDocument, saveDocument } from '../core/documents.ts';
import { readImages, toDataUrl, type Images } from '../core/image.ts';
import { showDue } from '../due.ts';
import { imageCard } from './image-editor.ts';
import { field, h, type Field, type FieldOptions, type TextKeys } from './fields.ts';
import {
  emptyJob, isBangla, isGpa, needsQuotaDetails, options, readAnswers, readProfile, subjectsFor,
  type Address, type Answers, type Education, type Job, type Level, type Profile,
} from './schema.ts';

let profile: Profile;
let answers: Answers;
let images: Images;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// Saving -------------------------------------------------------------------
let timer: ReturnType<typeof setTimeout> | undefined;
const status = (text: string, failed = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', failed);
};
async function save() {
  clearTimeout(timer);
  timer = undefined;
  try {
    await chrome.storage.local.set({ profile, answers, images });
    status('All changes saved');
  } catch {
    status('Not saved. Reload this page and try again.', true);
  }
}
function saveSoon() {
  status('Saving…');
  clearTimeout(timer);
  timer = setTimeout(save, 300);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) void save(); });

// Sections -----------------------------------------------------------------
const sections: Record<string, Field[]> = {};
function refresh() {
  let total = 0;
  let all = 0;
  for (const [id, fields] of Object.entries(sections)) {
    // Twice, because clearing one field can hide another.
    fields.forEach((f) => f.update());
    fields.forEach((f) => f.update());
    const missing = fields.filter((f) => f.missing()).length;
    total += missing;
    all += fields.filter((f) => f.counts()).length;
    const badge = document.querySelector<HTMLElement>(`nav a[href="#${id}"] span`)!;
    badge.textContent = missing ? `${missing} left` : fields.length ? 'Done' : '';
    badge.classList.toggle('done', !missing);
  }
  $('summary').textContent = total
    ? `${total} ${total === 1 ? 'field' : 'fields'} left. You can fill forms before everything is done.`
    : 'Your profile is complete.';
  $('progress').style.setProperty('--done', String(all ? 1 - total / all : 0));
}
const changed = () => { refresh(); saveSoon(); };

type Add = <T extends object>(target: T, key: TextKeys<T>, label: string, o: FieldOptions, changed: () => void) => HTMLElement;
function build(id: string, body: (add: Add) => (Node | string)[]) {
  const fields: Field[] = (sections[id] = []);
  $(id).querySelector('.body')!.replaceChildren(...body((...args) => {
    const f = field(...args);
    fields.push(f);
    return f.el;
  }));
}
const grid = (...children: Node[]) => h('div', { className: 'grid' }, ...children);
const group = (title: string, ...children: (Node | string)[]) => h('fieldset', {}, h('legend', {}, title), ...children);
function check(label: string, on: boolean, set: (on: boolean) => void) {
  const box = h('input', { type: 'checkbox', checked: on });
  box.addEventListener('change', () => { set(box.checked); render(); saveSoon(); });
  return h('label', { className: 'check' }, box, label);
}

const english = (v: string) => !/^[a-z .\-()]+$/i.test(v) && 'Use English letters only';
const bangla = (v: string) => !isBangla(v) && 'Use Bangla letters only';
const digits = (min: number, max: number) => (v: string) =>
  !(/^\d+$/.test(v) && v.length >= min && v.length <= max) && (min === max ? `Enter ${min} digits` : `Enter ${min} to ${max} digits`);
const yesNo = () => ['Yes', 'No'];
const years = () => Array.from({ length: 45 }, (_, i) => String(new Date().getFullYear() - i));

function render() {
  const p = profile.personal;
  build('personal', (add) => {
    const f = (key: TextKeys<typeof p>, label: string, o: FieldOptions = {}) => add(p, key, label, o, changed);
    const person = (en: 'name' | 'father' | 'mother', bn: 'nameBn' | 'fatherBn' | 'motherBn', label: string) => [
      f(en, label, { max: 50, check: english }),
      f(bn, `${label} in Bangla`, { max: 50, check: bangla, bangla: true }),
    ];
    return [grid(
      ...person('name', 'nameBn', 'Your name'),
      ...person('father', 'fatherBn', 'Father’s name'),
      ...person('mother', 'motherBn', 'Mother’s name'),
      f('dob', 'Date of birth', { kind: 'date', hint: 'As on your SSC certificate' }),
      f('gender', 'Gender', { options: () => options.gender }),
      f('religion', 'Religion', { options: () => options.religion }),
      f('nationality', 'Nationality', { max: 50 }),
      f('marital', 'Marital status', { options: () => options.marital }),
      f('spouse', 'Spouse’s name', { max: 50, check: english, show: () => p.marital === 'Married' }),
      f('quota', 'Quota', { options: () => options.quota }),
      f('quotaDetails', 'Quota details', { max: 100, hint: 'Name, certificate number and date', show: () => needsQuotaDetails(p.quota) }),
      f('dictation', 'Do you need a dictation writer?', { options: yesNo, show: () => p.quota === 'Physically Challenged' }),
      f('depStatus', 'Departmental status', { options: () => options.depStatus }),
    )];
  });

  build('contact', (add) => {
    const f = (key: TextKeys<typeof p>, label: string, o: FieldOptions = {}) => add(p, key, label, o, changed);
    return [grid(
      f('mobile', 'Mobile number', { kind: 'tel', max: 11, check: (v) => !/^01[3-9]\d{8}$/.test(v) && 'Enter 11 digits, starting with 01' }),
      f('email', 'Email', { kind: 'email', max: 50, check: (v) => !/^\S+@\S+\.\S+$/.test(v) && 'Enter a full email address' }),
      f('hasNid', 'Do you have a National ID?', { options: yesNo }),
      f('nid', 'National ID number', { kind: 'number', show: () => p.hasNid === 'Yes', check: (v) => !/^(\d{10}|\d{13}|\d{17})$/.test(v) && 'Enter 10, 13 or 17 digits' }),
      f('hasBreg', 'Do you have a birth registration?', { options: yesNo }),
      f('breg', 'Birth registration number', { kind: 'number', show: () => p.hasBreg === 'Yes', check: digits(17, 17) }),
      f('hasPassport', 'Do you have a passport?', { options: yesNo }),
      f('passport', 'Passport number', { max: 15, show: () => p.hasPassport === 'Yes' }),
    )];
  });

  build('address', (add) => {
    const address = (a: Address) => grid(
      add(a, 'careOf', 'Care of', { max: 50 }, changed),
      add(a, 'village', 'Village, road, house or flat', { max: 150 }, changed),
      add(a, 'district', 'District', { options: () => Object.keys(options.upazilas) }, changed),
      add(a, 'upazila', 'Upazila or thana', {
        options: () => (options.upazilas as Record<string, string[]>)[a.district] ?? [], hint: 'Choose the district first',
      }, changed),
      add(a, 'post', 'Post office', { max: 50 }, changed),
      add(a, 'postcode', 'Post code', { kind: 'number', max: 4, check: digits(4, 4) }, changed),
    );
    return [
      group('Present address', address(profile.present)),
      group('Permanent address',
        check('Same as present address', profile.permanentSame, (on) => { profile.permanentSame = on; }),
        ...(profile.permanentSame ? [] : [address(profile.permanent)])),
    ];
  });

  build('education', (add) => {
    const level = (key: Level, lists: { exam: string[]; place: string[]; result: string[]; duration?: string[] }) => {
      const e: Education = profile[key];
      const school = key === 'ssc' || key === 'hsc';
      const f = (name: TextKeys<Education>, label: string, o: FieldOptions = {}) => add(e, name, label, o, changed);
      return grid(
        f('exam', school ? 'Examination' : 'Degree', { options: () => lists.exam }),
        f('subject', school ? 'Group' : 'Subject', { options: () => subjectsFor(key, e.exam), other: true, max: school ? 50 : 100, hint: 'If it isn’t listed, type it in' }),
        f('place', school ? 'Board' : 'University or institute', { options: () => lists.place.filter((x) => x !== 'Other'), other: true, max: school ? 50 : 100, hint: 'If it isn’t listed, type it in' }),
        ...(school ? [f('roll', 'Roll number', { kind: 'number', max: 20, check: digits(1, 20) })] : []),
        f('resultType', 'Result type', { options: () => lists.result }),
        f('result', 'GPA or CGPA', {
          kind: 'number', max: 4, show: () => isGpa(e.resultType),
          check: (v) => {
            const top = e.resultType.includes('4') ? 4 : 5;
            return !(/^\d(\.\d{1,2})?$/.test(v) && Number(v) >= 1 && Number(v) <= top) && `Enter a number from 1 to ${top}`;
          },
        }),
        f('year', 'Passing year', { options: years }),
        ...(lists.duration ? [f('duration', 'Course duration', { options: () => lists.duration! })] : []),
      );
    };
    const degree = (key: 'gra' | 'mas', label: string, body: () => Node) => [
      check(label, profile[key].enabled, (on) => { profile[key].enabled = on; }),
      ...(profile[key].enabled ? [body()] : []),
    ];
    return [
      group('SSC or equivalent', level('ssc', { exam: options.sscExam, place: options.sscBoard, result: options.sscResult })),
      group('HSC or equivalent', level('hsc', { exam: options.hscExam, place: options.hscBoard, result: options.hscResult })),
      group('Graduation', ...degree('gra', 'I have a graduation degree', () =>
        level('gra', { exam: options.graExam, place: options.institutes, result: options.graResult, duration: options.graDuration }))),
      group('Master’s', ...degree('mas', 'I have a master’s degree', () =>
        level('mas', { exam: options.masExam, place: options.institutes, result: options.masResult, duration: options.masDuration }))),
    ];
  });

  build('experience', (add) => {
    const job = (j: Job, i: number) => {
      const f = (key: TextKeys<Job>, label: string, o: FieldOptions = {}) => add(j, key, label, o, changed);
      const remove = h('button', { type: 'button', className: 'quiet' }, 'Remove job');
      remove.addEventListener('click', () => {
        if (j.organization && !confirm(`Remove ${j.organization}?`)) return;
        profile.jobs.splice(i, 1);
        render();
        saveSoon();
        $('add-job').focus();
      });
      return group(`Job ${i + 1}`,
        grid(
          f('organization', 'Organization', { max: 100 }),
          f('designation', 'Designation', { max: 50 }),
          f('type', 'Employment type', { options: () => options.employment }),
          f('address', 'Office address', { max: 100 }),
          f('start', 'Start date', { kind: 'date' }),
          f('end', 'End date', { kind: 'date', show: () => !j.current, check: (v) => !!j.start && v < j.start && 'The end date is before the start date' }),
          f('salary', 'Last salary', { kind: 'number', optional: true, check: digits(1, 9), hint: 'Only some forms ask for this' }),
          f('description', 'What you do or did there', { kind: 'area', max: 300, wide: true, hint: 'Up to 300 characters' }),
        ),
        check('I work here now', j.current, (on) => { j.current = on; }),
        remove);
    };
    const add1 = h('button', { type: 'button', id: 'add-job' }, 'Add a job');
    add1.addEventListener('click', () => {
      profile.jobs.push(emptyJob());
      render();
      saveSoon();
      document.querySelector<HTMLElement>('#experience fieldset:last-of-type input')?.focus();
    });
    return [
      ...(profile.jobs.length ? profile.jobs.map(job) : [h('p', { className: 'empty' }, 'No jobs added. Leave this empty if you have no experience.')]),
      add1,
    ];
  });

  build('questions', () => {
    const entries = Object.entries(answers);
    if (!entries.length) {
      return [h('p', { className: 'empty' }, 'Nothing saved yet. Some forms ask extra questions, such as computer skills. Answer them on the form, then choose “Remember my answers” to reuse them.')];
    }
    return entries.map(([question, parts]) => {
      const remove = h('button', { type: 'button', className: 'quiet' }, 'Remove answer');
      remove.addEventListener('click', () => { delete answers[question]; render(); saveSoon(); });
      return h('div', { className: 'answer' }, h('div', {}, h('strong', {}, question), h('p', {}, Object.values(parts).join(', '))), remove);
    });
  });
  refresh();
}

function renderImages() {
  const badge = document.querySelector<HTMLElement>('nav a[href="#pictures"] span')!;
  const mark = () => {
    badge.textContent = images.photo && images.signature ? 'Done' : '';
    badge.classList.add('done');
  };
  const cards = (['photo', 'signature'] as const).map((kind) => imageCard(kind, images, async () => { mark(); await save(); }, (problem) => status(problem, true)));
  $('pictures').querySelector('.body')!.replaceChildren(...cards);
  mark();
}

// Backup -------------------------------------------------------------------
$('export').addEventListener('click', async () => {
  const { applications } = await chrome.storage.local.get(['applications']);
  const documents = await Promise.all((await allDocuments()).map(async ({ app, kind, savedAt, blob }) => ({ app, kind, savedAt, data: await toDataUrl(blob) })));
  const url = URL.createObjectURL(new Blob([JSON.stringify({ profile, answers, images, applications: readApplications(applications), documents }, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: 'job-profile.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const input = $<HTMLInputElement>('file');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (raw?.profile?.version !== 1) throw new Error('not a profile');
    if (!confirm('Replace your saved details and applications with this backup?')) return;
    profile = readProfile(raw.profile);
    answers = readAnswers(raw.answers);
    // Backups from version 0.1 have no pictures or applications, so those are kept.
    if (raw.images) images = readImages(raw.images);
    if (raw.applications) await chrome.storage.local.set({ applications: readApplications(raw.applications) });
    if (Array.isArray(raw.documents)) {
      for (const old of await allDocuments()) await removeDocument(old.key);
      for (const d of raw.documents) await saveDocument(String(d.app), d.kind, fromDataUrl(String(d.data)), String(d.savedAt));
    }
    render();
    renderImages();
    await save();
  } catch {
    status('That file isn’t a profile backup. Choose a file saved from this page.', true);
  }
});

$('erase').addEventListener('click', async () => {
  if (!confirm('Delete your profile, pictures, applications and saved documents from this browser? This can’t be undone. Save a backup first if you may need them again.')) return;
  clearTimeout(timer);
  timer = undefined;
  try {
    for (const { key } of await allDocuments()) await removeDocument(key);
    await chrome.storage.local.clear();
    location.reload();
  } catch {
    status('Not everything was deleted. Try again.', true);
  }
});

// Start --------------------------------------------------------------------
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    document.querySelectorAll('aside nav a').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === `#${e.target.id}`));
  }
}, { rootMargin: '-15% 0px -75% 0px' });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.applications) showDue(changes.applications.newValue);
  if (area !== 'local' || !changes.answers) return;
  const next = readAnswers(changes.answers.newValue);
  if (JSON.stringify(next) === JSON.stringify(answers)) return;
  answers = next;
  render();
});
const stored = await chrome.storage.local.get(['profile', 'answers', 'images', 'applications']);
showDue(stored.applications);
profile = readProfile(stored.profile);
answers = readAnswers(stored.answers);
images = readImages(stored.images);
render();
renderImages();
document.querySelectorAll('main section').forEach((s) => spy.observe(s));
