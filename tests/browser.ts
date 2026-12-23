import { mkdir } from 'node:fs/promises';
import { deepStrictEqual as same, ok } from 'node:assert';
import { HOST, launch, type BrowserName } from './driver.ts';
import { respond } from './form.ts';
import { enter } from './person.ts';

const name = (process.argv[2] ?? 'chrome') as BrowserName;
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: respond });
const browser = await launch(name);

const panel = `[...document.documentElement.children].find((e) => e.shadowRoot).shadowRoot`;
// The extension adds its button shortly after the page loads.
const ready = `(async () => {
  for (let i = 0; i < 100 && ![...document.documentElement.children].some((e) => e.shadowRoot); i++) await new Promise((r) => setTimeout(r, 50));
})()`;
const clickFill = `(async () => {
  await ${ready};
  const root = ${panel}, start = root.querySelector('.start');
  start.click();
  for (let i = 0; i < 100 && (start.disabled || root.querySelector('.panel').hidden); i++) await new Promise((r) => setTimeout(r, 50));
  return { title: root.querySelector('h2').textContent, issues: [...root.querySelectorAll('.issue')].map((b) => [...b.children].map((c) => c.textContent)) };
})()`;
const readForm = `Object.fromEntries([...document.querySelectorAll('form input, form select, form textarea')].map((e) =>
  [e.name, e.type === 'checkbox' ? e.checked : e.tagName === 'SELECT' ? (e.value && e.selectedOptions[0].text) : e.value]))`;
type Result = { title: string; issues: string[][] };

try {
  const url = `http://${HOST}:${server.port}/application.php`;

  const early = await browser.open(url);
  same((await early.run<Result>(clickFill)).title, 'Add your details first');

  const profile = await browser.open(`${browser.extension}/page.html`);
  // Firefox can't capture extension pages this way.
  const shoot = shots && name === 'chrome';
  if (shoot) await profile.screenshot(`${shots}/${name}-profile-empty.png`);
  await enter(profile);
  same(await profile.run(`document.getElementById('summary').textContent`), 'Your profile is complete.');
  same(await profile.run(`[...document.querySelectorAll('.note.error')].map((n) => n.textContent)`), []);
  if (shoot) await profile.screenshot(`${shots}/${name}-profile.png`);

  const form = await browser.open(url);
  const verdict = `(async () => { await ${ready}; const el = ${panel}.querySelector('.verdict'); for (let i = 0; i < 60 && el.hidden; i++) await new Promise((r) => setTimeout(r, 50)); return el.textContent; })()`;
  same(await form.run(verdict), 'Within this form’s limits');
  const first = await form.run<Result>(clickFill);
  if (shots) await form.screenshot(`${shots}/${name}-filled.png`);
  const unlisted = ['Board/Institute', '"Test University Not Listed" is not in the list, so it was entered as Other'];
  same(first.issues, [unlisted, ['Do you have computer operating skills?', 'Still empty']]);

  const values = await form.run<Record<string, unknown>>(readForm);
  const address = (p: string) => ({
    [`${p}_careof`]: 'Test Father', [`${p}_village`]: 'House 1, Road 2', [`${p}_district`]: 'Bogura',
    [`${p}_upazila`]: 'Adamdighi', [`${p}_post`]: 'Adamdighi', [`${p}_postcode`]: '5890',
  });
  const today = await form.run<string>(`(d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'))(new Date())`);
  const job = (i: number, organization: string, start: string, end: string) => ({
    [`job[${i}][employment_type]`]: 'Private Organization', [`job[${i}][organization]`]: organization, [`job[${i}][designation]`]: 'Officer',
    [`job[${i}][office_address]`]: 'Dhaka', [`job[${i}][job_start_date]`]: start, [`job[${i}][job_end_date]`]: end, [`job[${i}][job_description]`]: 'Office work',
  });
  const expected: Record<string, unknown> = {
    name: 'Test Applicant', name_bn: 'পরীক্ষা আবেদনকারী', father: 'Test Father', father_bn: 'পরীক্ষা পিতা', mother: 'Test Mother', mother_bn: 'পরীক্ষা মাতা',
    dob: '1999-05-17', nationality: 'Bangladeshi', religion: 'Islam', gender: 'Female', nid: 'Yes', nid_no: '1234567890', breg: 'No', breg_no: '',
    passport: 'No', passport_no: '', marital_status: 'Married', spouse_name: 'Test Spouse', mobile: '01700000000', confirm_mobile: '01700000000',
    email: 'test@example.com', quota: 'Not Applicable', dep_status: 'Not Applicable', same_as_present: false,
    ...address('present'), ...address('permanent'),
    ssc_exam: 'S.S.C', ssc_roll: '123456', ssc_group: 'Science', ssc_group_other: '', ssc_board: 'Rajshahi', ssc_board_other: '',
    ssc_result_type: 'GPA(out of 5)', ssc_result: '4.88', ssc_year: '2015',
    hsc_exam: 'H.S.C', hsc_roll: '654321', hsc_group: 'Science', hsc_group_other: '', hsc_board: 'Rajshahi', hsc_board_other: '',
    hsc_result_type: '1st Division', hsc_result: '', hsc_year: '2017',
    gra_exam: 'Honors', gra_subject: 'Accounting', gra_subject_other: '', gra_institute: 'Other', gra_institute_other: 'Test University Not Listed',
    gra_result_type: 'CGPA(out of 4)', gra_result: '3.52', gra_year: '2021', gra_duration: '04 Years',
    if_applicable_mas: true, mas_exam: 'M.B.A', mas_subject: 'Accounting', mas_subject_other: '', mas_institute: 'ASA University Bangladesh', mas_institute_other: '',
    mas_result_type: 'CGPA(out of 4)', mas_result: '3.7', mas_year: '2023', mas_duration: '02 Years',
    if_applicable_exp: true, 'job[0][currently_working]': true,
    ...job(0, 'New Company', '2023-01-01', today), ...job(1, 'Old Company', '2021-06-01', '2022-12-31'),
    'other_exp[0][value]': '', captcha: '', agree: false,
  };
  same(values, expected);
  same(await form.run('alerts'), []);
  ok(!(await form.run('window.submitted ?? false')), 'the extension must never submit');

  // Filling again changes nothing.
  await form.run(clickFill);
  same(await form.run(readForm), expected);

  // An answer given once is reused on the next form.
  await form.run(`(async () => { document.getElementById('q1').value = '10'; ${panel}.querySelector('.remember').click(); await new Promise((r) => setTimeout(r, 300)); })()`);
  const next = await browser.open(url);
  same((await next.run<Result>(clickFill)).issues, [unlisted]);
  same((await next.run<Record<string, unknown>>(readForm))['other_exp[0][value]'], 'Yes');
  // Ticking the declaration compares the form with the profile.
  const readPanel = `({ title: ${panel}.querySelector('h2').textContent, issues: [...${panel}.querySelectorAll('.issue')].map((b) => [...b.children].map((c) => c.textContent)), problems: [...${panel}.querySelectorAll('.problem')].map((e) => e.textContent) })`;
  type Panel = Result & { problems: string[] };
  const agree = `(async () => { const box = document.querySelector('[name=agree]'); box.checked = false; box.click(); await new Promise((r) => setTimeout(r, 500)); return ${readPanel}; })()`;
  const clean = await next.run<Panel>(agree);
  same(clean, { title: 'Everything matches your profile', issues: [], problems: [] });
  await next.run(`(() => { document.getElementById('father').value = 'Wrong Name'; document.getElementById('ssc_result').value = '4.80'; document.getElementById('present_post').value = ''; })()`);
  same((await next.run<Panel>(agree)).issues, [
    ["Father's Name", 'The form has "Wrong Name". Your profile has "Test Father".'],
    ['Post Office', 'Empty here. Your profile has "Adamdighi".'],
    ['GPA', 'The form has "4.80". Your profile has "4.88".'],
  ]);
  if (shots) await next.screenshot(`${shots}/${name}-review.png`);
  same((await next.run<Record<string, unknown>>(readForm)).father, 'Wrong Name', 'checking must not change the form');

  // Filling again keeps what a person typed or chose, until they ask to replace it.
  await next.run(`(() => { const u = document.getElementById('present_upazila'); u.selectedIndex = [...u.options].findIndex((o) => o.value && o.text !== 'Adamdighi'); u.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const chosen = (await next.run<Record<string, unknown>>(readForm)).present_upazila;
  const again = (await next.run<Result>(clickFill)).issues;
  const kept = await next.run<Record<string, unknown>>(readForm);
  same([kept.father, kept.ssc_result, kept.present_upazila, kept.present_post], ['Wrong Name', '4.80', chosen, 'Adamdighi']);
  same(again.filter(([, reason]) => reason.startsWith('Kept')).length, 3);
  await next.run(`(async () => { ${panel}.querySelector('.replace').click(); await new Promise((r) => setTimeout(r, 1500)); })()`);
  const replaced = await next.run<Record<string, unknown>>(readForm);
  same([replaced.father, replaced.ssc_result, replaced.present_upazila], ['Test Father', '4.88', 'Adamdighi']);

  // Eligibility problems show before filling.
  const strict = await browser.open(`${url}?strict`);
  same(await strict.run(verdict), '3 eligibility problems');
  const reasons = await strict.run<Panel>(`(async () => { ${panel}.querySelector('.verdict').click(); await new Promise((r) => setTimeout(r, 300)); return ${readPanel}; })()`);
  same(reasons.title, 'You may not be eligible');
  same(reasons.problems.slice(0, 2), ['You were 27 years, 5 months and 16 days old on 1 November 2026. The limit is 25.', 'People from Bogura can’t apply for this post.']);
  if (shots) await strict.screenshot(`${shots}/${name}-eligibility.png`);

  // Filled forms are tracked once, with a reminder count on the icon.
  const tracked = `chrome.storage.local.get(['applications']).then((s) => s.applications)`;
  const [app, ...others] = await profile.run<Record<string, string>[]>(tracked);
  same([app.post, app.organization, app.status, others.length], ['Test Officer', 'Test Office (TEST)', 'filled', 0]);
  same(await profile.run('chrome.action.getBadgeText({})'), '1');

  // Filling also keeps the circular, and nothing else.
  const files = `new Promise((done) => { const open = indexedDB.open('documents'); open.onsuccess = () => { const all = open.result.transaction('files').objectStore('files').getAll(); all.onsuccess = async () => { open.result.close(); done(await Promise.all(all.result.map(async (d) => [d.kind, d.blob.type, (await d.blob.text()).slice(10)]))); }; }; })`;
  same(await profile.run(files), [['circular', 'application/pdf', 'circular']]);

  // The User ID page offers to save the ID, sets a payment date and keeps the unpaid copy.
  const submitted = await browser.open(url.replace('application.php', 'submitted.php'));
  await submitted.run(`(async () => { await ${ready}; for (let i = 0; i < 100 && !${panel}.querySelector('.main'); i++) await new Promise((r) => setTimeout(r, 50)); ${panel}.querySelector('.main').click(); await new Promise((r) => setTimeout(r, 500)); })()`);
  const [paid] = await profile.run<Record<string, string>[]>(tracked);
  same([paid.userId, paid.status, paid.payBy.length], ['ABCD1234', 'submitted', 16]);

  same(await profile.run(files), [['circular', 'application/pdf', 'circular'], ['copy', 'application/pdf', 'copy']]);

  // A picture is cropped and whitened once, then added at the size the form asks for.
  const save = (kind: string, w: number, h: number) => `(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: ${w}, height: ${h} }), g = c.getContext('2d');
    g.fillStyle = '#b9c4cc'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#30221a'; g.fillRect(c.width * .3, c.height * .4, c.width * .4, c.height * .6);
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'x.png', { type: 'image/png' }));
    const card = document.getElementById('image-${kind}'), input = card.querySelector('input[type=file]');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    for (let i = 0; i < 60 && !card.querySelector('canvas'); i++) await new Promise((r) => setTimeout(r, 50));
    const white = card.querySelector('input[type=checkbox]');
    if (!white.checked) white.click();
    card.querySelector('.primary').click();
    for (let i = 0; i < 60 && !card.querySelector('img'); i++) await new Promise((r) => setTimeout(r, 50));
    const image = await createImageBitmap(await (await fetch(card.querySelector('img').src)).blob());
    c.width = image.width; c.height = image.height; g.drawImage(image, 0, 0);
    return [c.width, c.height, g.getImageData(3, 3, 1, 1).data[0] > 250, g.getImageData(c.width / 2, c.height * .8, 1, 1).data[0] < 70];
  })()`;
  same(await profile.run(save('photo', 900, 1200)), [600, 600, true, true]);
  same(await profile.run(save('signature', 900, 240)), [300, 80, true, true]);
  if (shoot) await profile.screenshot(`${shots}/${name}-pictures.png`);
  await Bun.sleep(300);
  const upload = await browser.open(url.replace('application.php', 'upload.php'));
  same((await upload.run<Result>(clickFill)).title, 'Pictures added');
  same(await upload.run(`Promise.all([...document.querySelectorAll('input[type=file]')].map(async (i) => { const b = await createImageBitmap(i.files[0]); return [i.files[0].name, b.width, b.height, i.files[0].size < 60 * 1024]; }))`),
    [['photo.jpg', 300, 300, true], ['signature.jpg', 300, 80, true]]);
  if (shots) await upload.screenshot(`${shots}/${name}-upload.png`);

  const applications = await browser.open(`${browser.extension}/applications.html`);
  same(await applications.run(`[...document.querySelectorAll('summary strong, summary .status')].map((e) => e.textContent)`), ['Test Officer', 'Submitted, fee not paid']);
  same(await applications.run(`[...document.querySelectorAll('.documents .saved span')].map((e) => e.textContent.split(', saved')[0])`), ['TEST - Test Officer - Circular.pdf', 'TEST - Test Officer - Applicant copy - ABCD1234.pdf']);
  if (shoot) {
    await applications.run(`document.querySelector('details').open = true`);
    await applications.screenshot(`${shots}/${name}-applications.png`);
  }

  // The toolbar popup fills through a message to the page.
  const viaPopup = await browser.open(url);
  await viaPopup.run(ready);
  await profile.run(`chrome.tabs.query({}).then((tabs) => Promise.allSettled(tabs.map(async (t) => {
    if ((await chrome.tabs.sendMessage(t.id, { type: 'status' }))?.form) await chrome.tabs.sendMessage(t.id, { type: 'fill' });
  })))`);
  await Bun.sleep(1500);
  same((await viaPopup.run<Record<string, unknown>>(readForm)).gra_institute_other, 'Test University Not Listed');
  // Deleting leaves nothing behind.
  await profile.run(`(() => { window.confirm = () => true; document.getElementById('erase').click(); })()`);
  await Bun.sleep(1500);
  same(await profile.run('chrome.storage.local.get(null).then((all) => Object.keys(all).filter((k) => k !== "reminded"))'), []);
  same(await profile.run(files), []);
  console.log(`${name}: passed (${first.title.toLowerCase()})`);
} finally {
  await browser.close();
  await server.stop(true);
}
