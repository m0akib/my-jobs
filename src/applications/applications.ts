import { bySoonest, emptyApplication, nextStep, readApplications, STAGES, STATUSES, type Application, type Status } from '../core/applications.ts';
import { hoursFromNow, show, timeLeft } from '../core/dates.ts';
import { allDocuments, fileName, KINDS, keyOf, MAX_MB, removeDocument, saveDocument, siteOf, type Kind, type Saved } from '../core/documents.ts';
import { showDue } from '../due.ts';
import { field, h, type FieldOptions, type TextKeys } from '../profile/fields.ts';

let list: Application[] = [];
let documents = new Map<string, Saved>();
const say = (text: string) => { $('status').textContent = text; };
const open = new Set<string>();
const $ = (id: string) => document.getElementById(id)!;

let timer: ReturnType<typeof setTimeout> | undefined;
async function save() {
  clearTimeout(timer);
  timer = undefined;
  try {
    await chrome.storage.local.set({ applications: list });
    $('status').textContent = 'All changes saved';
  } catch {
    $('status').textContent = 'Not saved. Reload this page and try again.';
  }
}
function saveSoon() {
  $('status').textContent = 'Saving…';
  clearTimeout(timer);
  timer = setTimeout(save, 300);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) void save(); });

function count() {
  const soon = list.filter((a) => nextStep(a).soon).length;
  $('summary').textContent = !list.length ? '' : soon ? `${soon} due within 48 hours. You get a reminder while the browser is open.` : 'Nothing is due within 48 hours.';
  showDue(list);
}

function svg(path: string, className: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 20 20');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', className);
  const line = document.createElementNS(el.namespaceURI, 'path');
  line.setAttribute('d', path);
  el.append(line);
  return el;
}

/** Status as a row of stages, so progress is visible at a glance. */
function stages(app: Application, changed: () => void) {
  const all = Object.keys(STAGES) as Status[];
  const row = h('div', { className: 'stages' });
  const paint = () => [...row.children].forEach((el, i) => el.classList.toggle('reached', i <= all.indexOf(app.status)));
  row.append(...all.map((status) => {
    const radio = h('input', { type: 'radio', name: `status-${app.id}`, value: status, checked: app.status === status });
    radio.addEventListener('change', () => { app.status = status; paint(); changed(); });
    return h('label', {}, radio, h('span', {}, STAGES[status]));
  }));
  paint();
  return h('fieldset', { className: 'progress' }, h('legend', {}, 'Where are you with this?'), row);
}

const HELP: Record<Kind, string> = {
  circular: 'Saved automatically when you fill the form, or from the site’s home page.',
  copy: 'Saved from the page you see after submitting. You can also add it yourself.',
  admit: 'Download it when it’s published, then add it here.',
};
const PAGES: Record<Kind, string> = { circular: '', copy: 'applicantcopy.php', admit: 'admitcard' };

function documentRow(app: Application, kind: Kind): HTMLElement {
  const row = h('li');
  const key = keyOf(app.id, kind);
  const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
  const button = (text: string, run: () => unknown, className = 'small') => {
    const el = h('button', { type: 'button', className }, text);
    el.setAttribute('aria-label', `${text}: ${KINDS[kind]}`);
    el.addEventListener('click', () => void Promise.resolve(run()).catch((error) => { console.error(error); say('That didn’t work. Reload this page and try again.'); }));
    return el;
  };
  const use = (saved: Saved, how: 'open' | 'download') => {
    const url = URL.createObjectURL(saved.blob);
    h('a', how === 'open' ? { href: url, target: '_blank' } : { href: url, download: fileName(app, kind) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const draw = () => {
    const saved = documents.get(key);
    const site = siteOf(app);
    row.className = saved ? 'saved' : '';
    row.replaceChildren(
      svg('M5 2.5h6.5L16 7v10.5H5zM11.5 2.5V7H16', 'file'),
      h('div', { className: 'about' },
        h('strong', {}, KINDS[kind]),
        h('span', {}, saved ? `${fileName(app, kind)}, saved ${show(saved.savedAt.slice(0, 10))}` : HELP[kind])),
      h('div', { className: 'actions' },
        ...(saved ? [
          button('Open', () => use(saved, 'open')),
          button('Download', () => use(saved, 'download')),
          button('Remove', async () => {
            if (!confirm(`Remove the saved ${KINDS[kind].toLowerCase()}?`)) return;
            await removeDocument(key);
            documents.delete(key);
            draw();
          }, 'small quiet'),
        ] : [
          ...(site ? [h('a', { href: `https://${site}/${PAGES[kind]}`, target: '_blank', rel: 'noreferrer' }, 'Go to the site')] : []),
          button('Add PDF', () => input.click()),
        ])),
      input);
  };
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (!(await saveDocument(app.id, kind, file))) return say(`That isn’t a PDF under ${MAX_MB} MB. Choose another file.`);
      documents = await loadDocuments();
      draw();
      say(`${KINDS[kind]} saved`);
    } catch (error) {
      console.error(error);
      say('Not saved. Your browser may be out of space.');
    }
  });
  draw();
  return row;
}
const loadDocuments = async () => new Map((await allDocuments()).map((d) => [d.key, d]));

function card(app: Application): HTMLElement {
  const title = h('strong');
  const organization = h('span', { className: 'org' });
  const status = h('span', { className: 'status' });
  const step = h('span', { className: 'step' });
  const head = () => {
    title.textContent = app.post || 'Untitled application';
    organization.textContent = app.organization;
    status.textContent = STATUSES[app.status];
    const next = nextStep(app);
    const left = next.due && !next.late ? timeLeft(next.due) : '';
    step.textContent = left ? `${next.text} (${left})` : next.text;
    step.className = `step${next.soon ? ' soon' : next.late ? ' late' : ''}`;
    count();
  };
  const changed = () => { head(); saveSoon(); };
  const add = (key: TextKeys<Application>, label: string, o: FieldOptions = {}) => {
    const f = field(app, key, label, o, changed);
    f.update();
    return f;
  };
  const payBy = add('payBy', 'Pay the fee by', { kind: 'datetime-local', hint: 'Often 72 hours after you submit, sometimes 48. Check the circular.' });

  const progress = stages(app, () => {
    if (app.status === 'submitted' && !app.payBy) {
      app.payBy = hoursFromNow(72);
      payBy.update();
    }
    changed();
  });
  const remove = h('button', { type: 'button', className: 'quiet' }, 'Remove application');
  remove.addEventListener('click', () => {
    if (!confirm(`Remove ${app.post || 'this application'} and its documents from your list?`)) return;
    list = list.filter((a) => a !== app);
    for (const kind of Object.keys(KINDS) as Kind[]) void removeDocument(keyOf(app.id, kind));
    render();
    void save();
  });
  const el = h('details', { open: open.has(app.id) },
    h('summary', {}, h('div', { className: 'what' }, title, organization), h('div', { className: 'when' }, status, step), svg('M5 7.5l5 5 5-5', 'chevron')),
    h('div', { className: 'inside' },
      progress,
      h('section', {}, h('h3', {}, 'Documents'), h('ul', { className: 'documents' }, ...(Object.keys(KINDS) as Kind[]).map((kind) => documentRow(app, kind)))),
      h('section', {}, h('h3', {}, 'Details'),
        h('div', { className: 'grid' },
          add('post', 'Post').el,
          add('organization', 'Organization', { hint: 'Used in your document names' }).el,
          add('userId', 'User ID', { max: 20, hint: 'On your applicant’s copy' }).el,
          payBy.el,
          add('deadline', 'Applications close', { kind: 'datetime-local' }).el,
          add('examDate', 'Exam date', { kind: 'date' }).el,
          add('notes', 'Notes', { kind: 'area', wide: true, hint: 'Don’t keep passwords here. This isn’t encrypted.' }).el)),
      h('div', { className: 'actions foot' },
        ...(app.url ? [h('a', { href: app.url, target: '_blank', rel: 'noreferrer' }, 'Open the form')] : []),
        remove)));
  el.addEventListener('toggle', () => { if (el.open) open.add(app.id); else open.delete(app.id); });
  head();
  return el;
}
function render() {
  $('list').replaceChildren(...(list.length ? bySoonest(list).map(card)
    : [h('div', { className: 'blank' }, h('h2', {}, 'No applications yet'), h('p', {}, 'Fill a Teletalk form and it appears here with its closing time and circular. For other sites, add one yourself.'))]));
  count();
}
$('add').addEventListener('click', () => {
  const app = emptyApplication(crypto.randomUUID());
  list.push(app);
  open.add(app.id);
  render();
  saveSoon();
  document.querySelector<HTMLElement>('details[open] .grid input')?.focus();
});
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes.documentsChanged) {
    documents = await loadDocuments();
    render();
  }
  if (area !== 'local' || !changes.applications || timer) return;
  const next = readApplications(changes.applications.newValue);
  if (JSON.stringify(next) === JSON.stringify(list)) return;
  list = next;
  render();
});
documents = await loadDocuments();
list = readApplications((await chrome.storage.local.get(['applications'])).applications);
render();
