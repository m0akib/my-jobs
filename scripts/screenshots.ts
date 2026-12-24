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
async function both(page: Page, name: string, element?: string) {
  for (const scheme of ['light', 'dark']) {
    await page.run(`(async () => { document.documentElement.style.colorScheme = '${scheme}'; document.getAnimations().forEach((a) => a.finish()); await new Promise((r) => setTimeout(r, 400)); })()`);
    await page.screenshot(`${out}/${name}-${scheme}.png`, element);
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
  await strict.screenshot(`${out}/panel-eligibility.png`, `${panel}.querySelector('.panel')`);

  // Something typed by hand first, which the extension keeps.
  const typed = await browser.open(`${site}/application.php`);
  await typed.run(`(() => { document.getElementById('present_post').value = 'Santahar'; })()`);
  await typed.run(press('.start'));
  await typed.screenshot(`${out}/panel-filled.png`, `${panel}.querySelector('.panel')`);
  // Then two slips, found when the declaration is ticked.
  await typed.run(`(async () => {
    const set = (id, value) => { document.getElementById(id).value = value; };
    set('present_post', 'Adamdighi'); set('ssc_roll', '123465'); set('email', ''); set('q1', '10'); set('captcha', '12345');
    document.querySelector('[name=agree]').click();
    await new Promise((r) => setTimeout(r, 500));
  })()`);
  await typed.screenshot(`${out}/panel-check.png`, `${panel}.querySelector('.panel')`);

  // A signature drawn here, on paper with uneven light.
  await profile.run(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 240 });
    const g = canvas.getContext('2d');
    const light = g.createLinearGradient(0, 0, 900, 240);
    light.addColorStop(0, '#d9d2c2'); light.addColorStop(1, '#bdb5a3');
    g.fillStyle = light; g.fillRect(0, 0, 900, 240);
    g.strokeStyle = '#1b2350'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D('M210 70c60-22 130-26 176-12M300 58c-14 44-30 84-48 118M330 150c14-26 42-30 44-12 2 20-36 38-40 16-2-12 26-24 42-22-6 18-4 32 10 28 14-6 22-26 34-34-6 16 14 22 8 34-6 10-22 6-22 0 24-2 40-22 50-36-4 18-10 32-10 42 8-18 20-38 34-38 10 2-2 26 6 34 12 6 26-20 34-38-4 16-10 32-2 36 14 2 24-22 32-36-2 14-8 26-4 38 10-20 20-36 32-36 12 2 0 24 6 34 20 10 70-30 150-52M250 196c130-16 290-20 430-10'));
    const file = new File([await new Promise((r) => canvas.toBlob(r, 'image/png'))], 'signature.png', { type: 'image/png' });
    const files = new DataTransfer(); files.items.add(file);
    const input = document.querySelector('#image-signature input[type=file]');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 800));
    document.activeElement.blur();
    document.head.append(Object.assign(document.createElement('style'), { textContent: '* { transition: none !important } #image-signature { width: 530px }' }));
    document.getElementById('image-signature').scrollIntoView({ block: 'center', behavior: 'instant' });
  })()`);
  await both(profile, 'signature', "document.getElementById('image-signature')");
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
