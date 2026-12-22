import { mkdir } from 'node:fs/promises';
import { deepStrictEqual as same, ok } from 'node:assert';
import { HOST, launch, type BrowserName } from './driver.ts';
import { formPage } from './form.ts';
import { enter } from './person.ts';

const name = (process.argv[2] ?? 'chrome') as BrowserName;
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response(formPage(), { headers: { 'content-type': 'text/html' } }) });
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
  await form.run(`(async () => { document.getElementById('q1').value = '10'; ${panel}.querySelector('.wide').click(); await new Promise((r) => setTimeout(r, 300)); })()`);
  const next = await browser.open(url);
  same((await next.run<Result>(clickFill)).issues, [unlisted]);
  same((await next.run<Record<string, unknown>>(readForm))['other_exp[0][value]'], 'Yes');
  // The toolbar popup fills through a message to the page.
  const viaPopup = await browser.open(url);
  await viaPopup.run(ready);
  await profile.run(`chrome.tabs.query({}).then((tabs) => Promise.allSettled(tabs.map(async (t) => {
    if ((await chrome.tabs.sendMessage(t.id, { type: 'status' }))?.form) await chrome.tabs.sendMessage(t.id, { type: 'fill' });
  })))`);
  await Bun.sleep(1500);
  same((await viaPopup.run<Record<string, unknown>>(readForm)).gra_institute_other, 'Test University Not Listed');
  console.log(`${name}: passed (${first.title.toLowerCase()})`);
} finally {
  await browser.close();
  await server.stop(true);
}
