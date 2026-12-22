import { fill, findForm, readQuestions, type Report } from '../adapters/teletalk.ts';
import { FILLED, type Issue } from '../core/fill.ts';
import { readAnswers, readProfile } from '../profile/schema.ts';
import css from './panel.css' with { type: 'text' };

const form = findForm();
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const type = (message as { type?: string })?.type;
  if (type === 'status') reply({ form: !!form });
  if (type === 'fill') { void run(); reply({}); }
});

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
let label = 'Fill this form';
const start = button(label, () => void run(), 'start');

if (form) {
  root.append(make('style', css), panel, start);
  document.documentElement.append(host);
  document.head.append(make('style', `[${FILLED}] { outline: 2px solid #0b5c86 !important; outline-offset: 1px; }`));
}

async function run() {
  if (!form || start.disabled) return;
  start.disabled = true;
  start.textContent = 'Filling…';
  try {
    const stored = await chrome.storage.local.get(['profile', 'answers']);
    if (!stored.profile) {
      show('Add your details first', [button('Add your details', () => void chrome.runtime.sendMessage({ type: 'edit' }), 'main')]);
    } else {
      report(await fill(form, readProfile(stored.profile), readAnswers(stored.answers)));
      label = 'Fill again';
    }
  } catch (error) {
    console.error('Job Form Autofill:', error);
    show('Filling stopped early', [make('p', 'Something on this form was unexpected. Check every field, or reload the page and try again.')]);
  } finally {
    start.disabled = false;
    start.textContent = label;
  }
}

function show(title: string, body: Node[]) {
  const close = button('Close', () => { panel.hidden = true; start.focus(); });
  const head = make('div', '', 'head');
  head.append(make('h2', title), close);
  panel.replaceChildren(head, ...body);
  panel.hidden = false;
}

function report({ filled, issues, questions }: Report) {
  const body: Node[] = [];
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
  if (questions) {
    const remember = button('Remember my answers to extra questions', async () => {
      const found = readQuestions(form!);
      const count = Object.keys(found).length;
      if (count) {
        const { answers } = await chrome.storage.local.get(['answers']);
        await chrome.storage.local.set({ answers: { ...readAnswers(answers), ...found } });
      }
      remember.textContent = count ? 'Answers saved for next time' : 'Answer the extra questions first, then choose this again';
    }, 'wide');
    body.push(remember);
  }
  body.push(make('p', 'Check everything, then type the verification code, tick the declaration and submit.'));
  show(`Filled ${filled} ${filled === 1 ? 'field' : 'fields'}`, body);
}

function jump({ el }: Issue) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}
