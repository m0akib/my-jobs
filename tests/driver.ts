/** Starts a real browser with the built extension and drives it over its own debugging protocol. */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export type BrowserName = 'chrome' | 'firefox';
export interface Page {
  /** Runs an expression in the page and returns its JSON value. Promises are awaited. */
  run<T = unknown>(expression: string): Promise<T>;
  /** The visible page, or only the element that `element` finds, at twice the size. */
  screenshot(path: string, element?: string): Promise<void>;
}
export interface Browser { extension: string; open(url: string): Promise<Page>; close(): Promise<void>; exited: Promise<void> }

const boxOf = (element: string) => `(() => { const { x, y, width, height } = (${element}).getBoundingClientRect(); return { x, y, width, height }; })()`;
export const HOST = 'ndr.teletalk.com.bd';
const wrap = (expression: string) => `(async () => JSON.stringify(await (${expression})) ?? 'null')()`;

type Send = (method: string, params?: object, session?: string) => Promise<any>;
function protocol(write: (text: string) => void) {
  let id = 0;
  const waiting = new Map<number, { done: (v: any) => void; fail: (e: Error) => void }>();
  const send: Send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++id, { done, fail: (e) => fail(new Error(`${method}: ${e.message}`)) });
    write(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
    setTimeout(() => fail(new Error(`${method} timed out`)), 30_000).unref();
  });
  const receive = (text: string) => {
    const message = JSON.parse(text);
    const call = waiting.get(message.id);
    if (!call) return;
    waiting.delete(message.id);
    if (message.error) call.fail(new Error(`${message.error.message ?? message.error}: ${message.message ?? ''}`));
    else call.done(message.result);
  };
  return { send, receive };
}
const which = (names: string[]) => {
  const found = names.map((n) => Bun.which(n)).find(Boolean);
  if (!found) throw new Error(`None of these browsers is installed: ${names.join(', ')}`);
  return found;
};

export async function launch(name: BrowserName, headless = true): Promise<Browser> {
  const dir = await mkdtemp(join(tmpdir(), 'autofill-'));
  const start = name === 'chrome' ? chrome : firefox;
  const { child, ...browser } = await start(dir, headless);
  const exited = new Promise<void>((done) => child.once('exit', () => done()));
  void exited.then(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return { ...browser, exited, close: async () => { child.kill(); await exited; } };
}
type Started = Omit<Browser, 'close' | 'exited'> & { child: ChildProcess };

async function chrome(dir: string, headless: boolean): Promise<Started> {
  const child = spawn(which(['google-chrome', 'chromium-browser', 'chromium', 'brave-browser']), [
    '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${dir}`, '--no-first-run',
    '--no-default-browser-check', '--window-size=1280,900', `--host-resolver-rules=MAP ${HOST} 127.0.0.1`,
    ...(headless ? ['--headless=new'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [input, output] = [child.stdio[3] as NodeJS.WritableStream, child.stdio[4] as NodeJS.ReadableStream];
  const { send, receive } = protocol((text) => input.write(text + '\0'));
  let buffer = Buffer.alloc(0);
  output.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (let end; (end = buffer.indexOf(0)) >= 0; buffer = buffer.subarray(end + 1)) receive(buffer.subarray(0, end).toString());
  });
  const { id } = await send('Extensions.loadUnpacked', { path: resolve('dist/chrome') });
  return {
    child,
    extension: `chrome-extension://${id}`,
    async open(url) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      await send('Page.enable', {}, sessionId);
      const { errorText } = await send('Page.navigate', { url }, sessionId);
      if (errorText) throw new Error(`${url}: ${errorText}`);
      const page: Page = {
        async run(expression) {
          const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: wrap(expression), awaitPromise: true, userGesture: true }, sessionId);
          if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
          return JSON.parse(result.value);
        },
        async screenshot(path, element) {
          const box = element && await page.run<{ x: number; y: number; width: number; height: number }>(boxOf(element));
          // Chrome may never draw a tab that is behind another one.
          await send('Page.bringToFront', {}, sessionId);
          const top = box && await page.run<number>('scrollY');
          const { data } = await send('Page.captureScreenshot', box ? { clip: { ...box, y: box.y + top!, scale: 2 } } : {}, sessionId);
          await Bun.write(path, Buffer.from(data, 'base64'));
        },
      };
      await loaded(page, url);
      return page;
    },
  };
}

async function firefox(dir: string, headless: boolean): Promise<Started> {
  const uuid = crypto.randomUUID();
  const prefs = {
    'network.dns.localDomains': HOST,
    'dom.security.https_first': false,
    'browser.shell.checkDefaultBrowser': false,
    'browser.aboutwelcome.enabled': false,
    'datareporting.policy.dataSubmissionEnabled': false,
    'extensions.webextensions.uuids': JSON.stringify({ 'job-form-autofill@m0akib': uuid }),
  };
  await Bun.write(join(dir, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});\n`).join(''));
  const child = spawn(which(['firefox']), ['--no-remote', '--profile', dir, '--remote-debugging-port=0', '--width=1280', '--height=900', ...(headless ? ['--headless'] : [])], {
    stdio: ['ignore', 'ignore', 'pipe'],
    // Lets the test read the extension's own pages, in this throwaway profile only.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  });
  const address = await new Promise<string>((done, fail) => {
    let log = '';
    child.stderr!.on('data', (chunk) => {
      log += chunk;
      const found = log.match(/WebDriver BiDi listening on (ws:\S+)/);
      if (found) done(found[1]);
    });
    child.once('exit', () => fail(new Error(`Firefox stopped early: ${log}`)));
    setTimeout(() => fail(new Error(`Firefox did not start: ${log}`)), 30_000).unref();
  });
  const socket = new WebSocket(`${address}/session`);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const { send, receive } = protocol((text) => socket.send(text));
  socket.onmessage = (event) => receive(String(event.data));
  await send('session.new', { capabilities: {} });
  const tab = async (url: string): Promise<string> => {
    if (!url.startsWith('moz-extension:')) {
      const { context } = await send('browsingContext.create', { type: 'tab' });
      await send('browsingContext.navigate', { context, url, wait: 'complete' });
      return context;
    }
    // Firefox won't navigate to extension pages. The extension opens its profile page when installed, and that can open the rest.
    if (!url.endsWith('/page.html')) {
      const context = await tab(`${new URL(url).protocol}//${new URL(url).host}/page.html`);
      await send('script.evaluate', { expression: `chrome.tabs.create({ url: ${JSON.stringify(url)} }).then(() => 0)`, target: { context }, awaitPromise: true });
    }
    for (let i = 0; i < 100; i++) {
      const { contexts } = await send('browsingContext.getTree', { maxDepth: 0 });
      const found = contexts.find((c: { url: string }) => c.url === url);
      if (found) return found.context;
      await Bun.sleep(100);
    }
    throw new Error(`${url} is not open. Open: ${(await send('browsingContext.getTree', { maxDepth: 0 })).contexts.map((c: { url: string }) => c.url).join(', ')}`);
  };
  await send('webExtension.install', { extensionData: { type: 'path', path: resolve('dist/firefox') } });
  // The profile page opens on install, in the current tab if that one is empty. Wait for it, so no test loads another page over it.
  await tab(`moz-extension://${uuid}/page.html`);
  return {
    child,
    extension: `moz-extension://${uuid}`,
    async open(url) {
      const context = await tab(url);
      const page: Page = {
        async run(expression) {
          const { result, exceptionDetails } = await send('script.evaluate', { expression: wrap(expression), target: { context }, awaitPromise: true, userActivation: true });
          if (exceptionDetails) throw new Error(exceptionDetails.text);
          return JSON.parse(result.value);
        },
        async screenshot(path, element) {
          const box = element && await page.run<object>(boxOf(element));
          const { data } = await send('browsingContext.captureScreenshot', { context, ...(box && { clip: { type: 'box', ...box } }) });
          await Bun.write(path, Buffer.from(data, 'base64'));
        },
      };
      await loaded(page, url);
      return page;
    },
  };
}

async function loaded(page: Page, url: string) {
  for (let i = 0; i < 100; i++) {
    if (await page.run<boolean>(`location.href !== 'about:blank' && document.readyState === 'complete'`).catch(() => false)) return;
    await Bun.sleep(100);
  }
  throw new Error(`${url} did not load`);
}
