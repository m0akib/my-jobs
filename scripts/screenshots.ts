/** Takes the README pictures from the real extension, with a made-up applicant. Run with `bun run screenshots`. Needs ffmpeg for the animation. */
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { HOST, launch, type Page } from '../tests/driver.ts';
import { respond } from '../tests/form.ts';
import { enter } from '../tests/person.ts';

const out = 'docs/images';
await mkdir(out, { recursive: true });
const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: respond });
const browser = await launch('chrome');
const panel = `[...document.documentElement.children].find((e) => e.shadowRoot).shadowRoot`;
const press = (selector: string) => `(async () => {
  for (let i = 0; i < 100 && ![...document.documentElement.children].some((e) => e.shadowRoot?.querySelector('${selector}')); i++) await new Promise((r) => setTimeout(r, 50));
  ${panel}.querySelector('${selector}').click();
  await new Promise((r) => setTimeout(r, 1500));
})()`;
/** Bangladesh time, as the extension stores it. */
const inHours = (hours: number) => new Date(Date.now() + (hours + 6) * 3600_000).toISOString().slice(0, 16);
async function both(page: Page, name: string) {
  for (const scheme of ['light', 'dark']) {
    await page.run(`(async () => { document.documentElement.style.colorScheme = '${scheme}'; await new Promise((r) => setTimeout(r, 400)); })()`);
    await page.screenshot(`${out}/${name}-${scheme}.png`);
  }
}

try {
  const site = `http://${HOST}:${server.port}`;
  const profile = await browser.open(`${browser.extension}/page.html`);
  await enter(profile);
  await profile.run('scrollTo(0, 0)');
  await both(profile, 'profile');

  const form = await browser.open(`${site}/application.php`);
  const frames = await mkdtemp(join(tmpdir(), 'fill-'));
  let frame = 0;
  const hold = async (times: number) => {
    const first = `${frames}/${String(frame++).padStart(3, '0')}.png`;
    await form.screenshot(first);
    for (let i = 1; i < times; i++) await Bun.write(`${frames}/${String(frame++).padStart(3, '0')}.png`, Bun.file(first));
  };
  await form.run(`(async () => { for (let i = 0; i < 100 && ![...document.documentElement.children].some((e) => e.shadowRoot); i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 500)); })()`);
  await hold(12);
  await form.run(press('.start'));
  await hold(16);
  const bottom = await form.run<number>('document.documentElement.scrollHeight - innerHeight');
  for (let i = 1; i <= 24; i++) {
    await form.run(`scrollTo({ top: ${Math.round((bottom * i) / 24)}, behavior: 'instant' })`);
    await hold(1);
  }
  await hold(12);
  await $`ffmpeg -y -loglevel error -framerate 8 -i ${frames}/%03d.png -vf ${'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none'} ${out}/demo.gif`;
  await rm(frames, { recursive: true });
  const strict = await browser.open(`${site}/application.php?strict`);
  await strict.run(press('.verdict'));
  await strict.screenshot(`${out}/eligibility.png`);
  const submitted = await browser.open(`${site}/submitted.php`);
  await submitted.run(press('.main'));

  await profile.run(`chrome.storage.local.get(['applications']).then(({ applications: [first] }) => chrome.storage.local.set({ applications: [
    { ...first, post: 'Assistant Officer', organization: 'Example Directorate (EXD)', payBy: '${inHours(30)}' },
    { id: 'demo-2', post: 'Junior Analyst', organization: 'Sample Authority (SMP)', status: 'filled', deadline: '${inHours(24 * 8)}' },
    { id: 'demo-3', post: 'Data Entry Operator', organization: 'Demo Board (DMB)', status: 'paid', userId: 'WXYZ5678' },
  ] }))`);
  const applications = await browser.open(`${browser.extension}/applications.html`);
  await applications.run(`document.querySelector('summary').click()`);
  await both(applications, 'applications');
} finally {
  await browser.close();
  await server.stop(true);
}
console.log(`Pictures saved in ${out}`);
