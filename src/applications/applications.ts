import { bySoonest, emptyApplication, nextStep, readApplications, STATUSES, type Application, type Status } from '../core/applications.ts';
import { hoursFromNow } from '../core/dates.ts';
import { field, h, type FieldOptions, type TextKeys } from '../profile/fields.ts';

let list: Application[] = [];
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
  $('summary').textContent = !list.length ? '' : soon ? `${soon} due within 48 hours` : 'Nothing due within 48 hours';
}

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
    step.textContent = next.text;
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

  const choice = h('select', { id: `status-${app.id}` }, ...Object.entries(STATUSES).map(([value, label]) => h('option', { value }, label)));
  choice.value = app.status;
  choice.addEventListener('change', () => {
    app.status = choice.value as Status;
    if (app.status === 'submitted' && !app.payBy) {
      app.payBy = hoursFromNow(72);
      payBy.update();
    }
    changed();
  });
  const remove = h('button', { type: 'button', className: 'quiet' }, 'Remove application');
  remove.addEventListener('click', () => {
    if (!confirm(`Remove ${app.post || 'this application'} from your list?`)) return;
    list = list.filter((a) => a !== app);
    render();
    void save();
  });
  const el = h('details', { open: open.has(app.id) },
    h('summary', {}, title, status, organization, step),
    h('div', { className: 'inside' },
      h('div', { className: 'grid' },
        h('div', { className: 'field' }, h('label', { htmlFor: choice.id }, 'Status'), choice, h('p', { className: 'note' })),
        add('userId', 'User ID', { max: 20, hint: 'On your applicant’s copy' }).el,
        add('post', 'Post').el,
        add('organization', 'Organization').el,
        add('deadline', 'Applications close', { kind: 'datetime-local' }).el,
        payBy.el,
        add('examDate', 'Exam date', { kind: 'date' }).el,
        add('notes', 'Notes', { kind: 'area', wide: true, hint: 'Don’t keep passwords here. This isn’t encrypted.' }).el),
      h('div', { className: 'actions' },
        ...(app.url ? [h('a', { href: app.url, target: '_blank', rel: 'noreferrer' }, 'Open the form')] : []),
        remove)));
  el.addEventListener('toggle', () => { if (el.open) open.add(app.id); else open.delete(app.id); });
  head();
  return el;
}
function render() {
  $('list').replaceChildren(...(list.length ? bySoonest(list).map(card)
    : [h('p', { className: 'empty' }, 'No applications yet. Fill a Teletalk form and it appears here with its closing date.')]));
  count();
}
$('add').addEventListener('click', () => {
  const app = emptyApplication(crypto.randomUUID());
  list.push(app);
  open.add(app.id);
  render();
  saveSoon();
  document.querySelector<HTMLElement>(`#status-${CSS.escape(app.id)}`)?.focus();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.applications || timer) return;
  const next = readApplications(changes.applications.newValue);
  if (JSON.stringify(next) === JSON.stringify(list)) return;
  list = next;
  render();
});
list = readApplications((await chrome.storage.local.get(['applications'])).applications);
render();
