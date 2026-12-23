import { bySoonest, nextStep, readApplications } from '../core/applications.ts';
import { h } from '../profile/fields.ts';

const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const say = (title: string, text: string) => { $('title').textContent = title; $('text').textContent = text; };

const { profile, applications } = await chrome.storage.local.get(['profile', 'applications']);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
// Rejects when the page has no content script, which means it is not a Teletalk page.
const ask = (type: string) => chrome.tabs.sendMessage(tab?.id ?? -1, { type }).catch(() => undefined);
const page = (await ask('status')) as { form: boolean; uploads: boolean } | undefined;

if (!profile) {
  say('Add your details first', 'Enter them once and reuse them on every form.');
  $('edit').textContent = 'Add your details';
  $('edit').className = 'primary';
} else if (page?.form) {
  say('Ready to fill', 'You check the form, type the code and submit it yourself.');
  $('fill').hidden = false;
} else if (page?.uploads) {
  say('Ready to add your pictures', 'Check them on the page before you continue.');
  $('fill').textContent = 'Add photo and signature';
  $('fill').hidden = false;
} else {
  say('No form on this page', 'Open a Teletalk application form, then choose Fill. If one is already open, reload it.');
}
const due = bySoonest(readApplications(applications)).filter((a) => { const s = nextStep(a); return s.due && !s.late; }).slice(0, 3);
$('next').hidden = !due.length;
$('next').append(...due.map((a) => {
  const step = nextStep(a);
  return h('li', {}, h('strong', {}, a.post || 'Untitled application'), h('span', { className: step.soon ? 'soon' : '' }, step.text));
}));
$('fill').addEventListener('click', async () => { await ask('fill'); window.close(); });
$('edit').addEventListener('click', async () => { await chrome.runtime.openOptionsPage(); window.close(); });
$('applications').addEventListener('click', async () => { await chrome.tabs.create({ url: chrome.runtime.getURL('applications.html') }); window.close(); });
