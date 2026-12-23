import { nextStep, readApplications } from './core/applications.ts';
import { documentKeys, fromDataUrl, saveDocument, type Kind } from './core/documents.ts';

const openApplications = () => void chrome.tabs.create({ url: chrome.runtime.getURL('applications.html') });

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.runtime.openOptionsPage();
});
// Content scripts can't open extension pages themselves.
chrome.runtime.onMessage.addListener((message) => {
  const type = (message as { type?: string })?.type;
  if (type === 'edit') void chrome.runtime.openOptionsPage();
  if (type === 'applications') openApplications();
});
// Documents live in the extension's own database, which content scripts can't reach.
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  const m = message as { type?: string; app: string; kind: Kind; data: string };
  if (m?.type === 'document-keys') documentKeys().then(reply, () => reply([]));
  else if (m?.type === 'save-document') {
    saveDocument(m.app, m.kind, fromDataUrl(m.data)).then(async (ok) => {
      if (ok) await chrome.storage.local.set({ documentsChanged: Date.now() });
      reply(ok);
    }).catch((error) => { console.error('Documents:', error); reply(false); });
  } else return false;
  return true;
});

// Reminders: a count on the icon, and one notification 48 hours and one 12 hours before each due time.
async function remind() {
  const stored = await chrome.storage.local.get(['applications', 'reminded']);
  const before = new Set(Array.isArray(stored.reminded) ? (stored.reminded as string[]) : []);
  const current = new Set<string>();
  let urgent = 0;
  for (const app of readApplications(stored.applications)) {
    const step = nextStep(app);
    if (!step.soon || !step.due) continue;
    urgent++;
    const close = step.due.getTime() - Date.now() <= 12 * 3600_000;
    const key = [app.id, app.status, step.due.getTime(), close ? 12 : 48].join('|');
    current.add(key);
    if (!before.has(key)) {
      await chrome.notifications.create(key, { type: 'basic', iconUrl: 'icons/128.png', title: step.text, message: [app.post, app.organization].filter(Boolean).join(', ') || 'Job application' });
    }
  }
  await chrome.action.setBadgeBackgroundColor({ color: '#b0261b' });
  await chrome.action.setBadgeText({ text: urgent ? String(urgent) : '' });
  const next = [...current];
  if (next.length !== before.size || next.some((k) => !before.has(k))) await chrome.storage.local.set({ reminded: next });
}
// One at a time, so two quick changes can't send the same notification twice.
let queue = Promise.resolve();
const check = () => { queue = queue.then(remind).catch((error) => console.error('Reminders:', error)); };

chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.applications) check(); });
chrome.alarms.onAlarm.addListener(check);
chrome.runtime.onStartup.addListener(check);
chrome.notifications.onClicked.addListener(openApplications);
void chrome.alarms.get('reminders').then((alarm) => { if (!alarm) void chrome.alarms.create('reminders', { periodInMinutes: 60 }); });
check();
