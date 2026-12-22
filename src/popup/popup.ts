const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const say = (title: string, text: string) => { $('title').textContent = title; $('text').textContent = text; };

const { profile } = await chrome.storage.local.get(['profile']);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
// Rejects when the page has no content script, which means it is not a Teletalk page.
const ask = (type: string) => chrome.tabs.sendMessage(tab?.id ?? -1, { type }).catch(() => undefined);
const page = (await ask('status')) as { form: boolean } | undefined;

if (!profile) {
  say('Add your details first', 'Enter them once and reuse them on every form.');
  $('edit').textContent = 'Add your details';
  $('edit').className = 'primary';
} else if (page?.form) {
  say('Ready to fill', 'You check the form, type the code and submit it yourself.');
  $('fill').hidden = false;
} else {
  say('No form on this page', 'Open a Teletalk application form, then choose Fill. If one is already open, reload it.');
}
$('fill').addEventListener('click', async () => { await ask('fill'); window.close(); });
$('edit').addEventListener('click', async () => { await chrome.runtime.openOptionsPage(); window.close(); });
export {};
