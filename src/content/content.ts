import { fill, findForm, findUploads, findUserId, readPost, readQuestions, review, type Report } from '../adapters/teletalk.ts';
import { emptyApplication, readApplications } from '../core/applications.ts';
import { hoursFromNow } from '../core/dates.ts';
import { eligibility } from '../core/eligibility.ts';
import { FILLED, type Issue } from '../core/fill.ts';
import { readImages, resized } from '../core/image.ts';
import { readAnswers, readProfile } from '../profile/schema.ts';
import css from './panel.css' with { type: 'text' };

const form = findForm();
const post = form && readPost(form);
const hasUploads = () => !form && findUploads().length > 0;

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const type = (message as { type?: string })?.type;
  if (type === 'status') reply({ form: !!form, uploads: hasUploads() });
  if (type === 'fill') { void run(); reply({}); }
});

// Panel --------------------------------------------------------------------
const host = document.createElement('div');
const root = host.attachShadow({ mode: 'open' });
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') =>
  Object.assign(document.createElement(tag), { textContent: text, className });
const button = (text: string, onClick: () => void, className = '') => {
  const el = make('button', text, className);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
};
const panel = make('div', '', 'panel');
panel.setAttribute('role', 'status');
panel.hidden = true;
const verdict = button('', () => void showEligibility(), 'verdict');
verdict.hidden = true;
let label = form ? 'Fill this form' : 'Add photo and signature';
const start = button(label, () => void run(), 'start');
const editDetails = () => button('Add your details', () => void chrome.runtime.sendMessage({ type: 'edit' }), 'main');

function show(title: string, body: Node[]) {
  const close = button('Close', () => { panel.hidden = true; (start.hidden ? host : start).focus(); });
  const head = make('div', '', 'head');
  head.append(make('h2', title), close);
  panel.replaceChildren(head, ...body);
  panel.hidden = false;
}
function mount() {
  root.append(make('style', css), panel, verdict, start);
  document.documentElement.append(host);
}

if (form) {
  mount();
  document.head.append(make('style', `[${FILLED}] { outline: 2px solid #0b5c86 !important; outline-offset: 1px; }`));
  void judge();
  // Ticking the declaration is the last step before submitting, so compare everything then.
  form.addEventListener('change', (event) => {
    const el = event.target as HTMLInputElement;
    if (el.name === 'agree' && el.checked) void check();
  });
} else if (hasUploads()) mount();
else void offerUserId();

// Actions ------------------------------------------------------------------
async function load() {
  const stored = await chrome.storage.local.get(['profile', 'answers']);
  return stored.profile ? { profile: readProfile(stored.profile), answers: readAnswers(stored.answers) } : null;
}

let busy = false;
async function run() {
  if (busy || (!form && !hasUploads())) return;
  busy = start.disabled = true;
  start.textContent = 'Filling…';
  try {
    if (!form) return await addPictures();
    const saved = await load();
    if (!saved) return show('Add your details first', [editDetails()]);
    const result = await fill(form, saved.profile, saved.answers);
    label = 'Fill again';
    const tracked = await track();
    report(`Filled ${result.filled} ${result.filled === 1 ? 'field' : 'fields'}`, result, [
      ...(result.questions ? [rememberButton()] : []),
      button('Check before submitting', () => void check(), 'wide'),
      ...(tracked ? [button('Saved to your applications. See the list', () => void chrome.runtime.sendMessage({ type: 'applications' }), 'link')] : []),
      make('p', 'Check everything, then type the verification code, tick the declaration and submit.'),
    ]);
  } catch (error) {
    console.error('Job Form Autofill:', error);
    show('Filling stopped early', [make('p', 'Something on this page was unexpected. Check every field, or reload the page and try again.')]);
  } finally {
    busy = start.disabled = false;
    start.textContent = label;
  }
}

function report(title: string, { issues }: Report, after: Node[], problems: string[] = []) {
  const body: Node[] = [];
  if (problems.length) body.push(sentences(problems, 'problem'));
  if (issues.length) {
    const list = make('ul');
    for (const issue of issues) {
      const go = button('', () => jump(issue), 'issue');
      go.append(make('strong', issue.label), make('span', issue.reason));
      const item = make('li');
      item.append(go);
      list.append(item);
    }
    body.push(make('p', `${issues.length} to check. Choose one to go to it.`), list);
  }
  show(title, [...body, ...after]);
}
function sentences(texts: string[], className = '') {
  const list = make('ul', '', 'plain');
  list.append(...texts.map((t) => make('li', t, className)));
  return list;
}

/** Compares the finished form with the profile. */
async function check() {
  const saved = await load();
  if (!form || !saved) return;
  const result = await review(form, saved.profile, saved.answers);
  const problems = post ? eligibility(post, saved.profile).problems : [];
  const clear = !result.issues.length && !problems.length;
  report(clear ? 'Everything matches your profile' : 'Check these before you submit', result, [
    make('p', clear ? 'Read the form once more yourself, then submit.' : 'You can still submit if these are what you intended.'),
  ], problems);
}

/** A short answer above the Fill button, shown before any typing. */
async function judge() {
  const saved = await load();
  if (!post || !saved) return;
  const { problems } = eligibility(post, saved.profile);
  verdict.textContent = problems.length ? `${problems.length} eligibility ${problems.length === 1 ? 'problem' : 'problems'}` : 'Within this form’s limits';
  verdict.classList.toggle('bad', problems.length > 0);
  verdict.hidden = false;
}
async function showEligibility() {
  const saved = await load();
  if (!post || !saved) return;
  const { problems, notes } = eligibility(post, saved.profile);
  show(problems.length ? 'You may not be eligible' : 'Within this form’s limits', [
    ...(problems.length ? [sentences(problems, 'problem')] : []),
    ...(notes.length ? [sentences(notes)] : []),
    make('p', 'This compares your profile with the limits set in the form. The circular may have more rules, so read it too.'),
  ]);
}

/** Adds the form to the applications list, or refreshes its details without touching your own notes. */
async function track(): Promise<boolean> {
  if (!post) return false;
  const list = readApplications((await chrome.storage.local.get(['applications'])).applications);
  const id = [location.hostname, post.code, post.reference].join('|');
  let app = list.find((a) => a.id === id);
  if (!app) list.push((app = { ...emptyApplication(id), post: post.name, organization: post.organization }));
  app.url = location.href;
  app.deadline = post.closes || app.deadline;
  await chrome.storage.local.set({ applications: list });
  return true;
}

/** After submitting, Teletalk shows a User ID that is needed to pay the fee. */
async function offerUserId() {
  const userId = findUserId();
  if (!userId) return;
  const find = async () => {
    const list = readApplications((await chrome.storage.local.get(['applications'])).applications);
    const here = list.filter((a) => a.id.startsWith(`${location.hostname}|`));
    return { list, app: here.some((a) => a.userId === userId) ? undefined : here.findLast((a) => !a.userId) };
  };
  const { app } = await find();
  if (!app) return;
  start.hidden = true;
  mount();
  const save = button(`Save ${userId}`, async () => {
    const { list, app: latest } = await find();
    if (!latest) return;
    latest.userId = userId;
    if (latest.status === 'filled') latest.status = 'submitted';
    latest.payBy ||= hoursFromNow(72);
    await chrome.storage.local.set({ applications: list });
    show('User ID saved', [
      make('p', 'You’ll get a reminder to pay the fee. The time is set to 72 hours from now, so change it if the circular says otherwise.'),
      button('Check the payment time', () => void chrome.runtime.sendMessage({ type: 'applications' }), 'wide'),
    ]);
  }, 'main');
  show('Save your User ID?', [make('p', `This page shows User ID ${userId}. Save it with ${app.post || 'your application'}?`), save]);
}

/** Puts the saved pictures into the form's upload boxes at the size it asks for. */
async function addPictures() {
  const images = readImages((await chrome.storage.local.get(['images'])).images);
  const added: string[] = [];
  const missing: string[] = [];
  for (const { input, kind, size } of findUploads()) {
    const saved = images[kind];
    if (!saved) { missing.push(`Your ${kind} isn’t saved yet.`); continue; }
    const blob = await resized(saved, size);
    const files = new DataTransfer();
    files.items.add(new File([blob], `${kind}.jpg`, { type: 'image/jpeg' }));
    input.files = files.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    added.push(`${kind === 'photo' ? 'Photo' : 'Signature'} added at ${size.width} × ${size.height}, ${Math.ceil(blob.size / 1024)} KB.`);
  }
  label = 'Add again';
  show(added.length ? 'Pictures added' : 'Save your pictures first', [
    sentences([...added, ...missing]),
    ...(missing.length ? [button('Add pictures to your profile', () => void chrome.runtime.sendMessage({ type: 'edit' }), 'main')] : []),
    ...(added.length ? [make('p', 'Check both pictures and the size this page asks for before you continue.')] : []),
  ]);
}

function rememberButton() {
  const remember = button('Remember my answers to extra questions', async () => {
    const found = readQuestions(form!);
    const count = Object.keys(found).length;
    if (count) {
      const { answers } = await chrome.storage.local.get(['answers']);
      await chrome.storage.local.set({ answers: { ...readAnswers(answers), ...found } });
    }
    remember.textContent = count ? 'Answers saved for next time' : 'Answer the extra questions first, then choose this again';
  }, 'wide remember');
  return remember;
}

function jump({ el }: Issue) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}
