/** A stand-in for a Teletalk form: same field names and dependent lists, made-up codes, nothing is sent anywhere. */
import { options as o, subjectsFor as subjects } from '../src/profile/schema.ts';

const code = (list: string[], text: string) => (text === 'Other' ? '9999' : String(list.indexOf(text) + 10));
const opts = (list: string[]) => `<option value="" selected>Select</option>${list.map((t) => `<option value="${code(list, t)}">${Bun.escapeHTML(t)}</option>`).join('')}`;
const row = (name: string, label: string, control: string, extra = '') => `<div class="form-group"><label for="${name}">${label}<span>*</span></label><span>${control}${extra}</span></div>`;
const text = (name: string, label: string, attrs = '') => row(name, label, `<input name="${name}" id="${name}" required ${attrs}>`);
const select = (name: string, label: string, list: string[], change = '', extra = '') =>
  row(name, label, `<select name="${name}" id="${name}" required onchange="${change}">${opts(list)}</select>`, extra);
const hidden = (name: string, attrs = '') => `<input name="${name}" id="${name}" class="extra" hidden ${attrs}>`;
const owned = (name: string, label: string) => select(name, label, ['Yes', 'No'], `reveal('${name}_no', chosen(this) === 'Yes')`, hidden(`${name}_no`));
const years = Array.from({ length: 24 }, (_, i) => String(2004 + i));

const address = (p: string, title: string) => `<fieldset><legend>${title}</legend>
  ${text(`${p}_careof`, 'Care Of', 'maxlength="50"')}
  ${row(`${p}_village`, 'Village/ Road/ House/ Flat', `<textarea name="${p}_village" id="${p}_village" maxlength="150" onpaste="return false" required></textarea>`)}
  ${select(`${p}_district`, 'District', Object.keys(o.upazilas), `fill('${p}_upazila', upazilas[chosen(this)])`)}
  ${select(`${p}_upazila`, 'Upazila/P.S', [])}
  ${text(`${p}_post`, 'Post Office')}${text(`${p}_postcode`, 'Post Code', 'type="number" min="1000" max="9999"')}</fieldset>`;

const level = (p: string, title: string, exam: string[], place: string[], result: string[], school: boolean, durations: string[] = []) => {
  const [subject, where] = school ? [`${p}_group`, `${p}_board`] : [`${p}_subject`, `${p}_institute`];
  const other = (name: string) => `reveal('${name}_other', chosen(this) === 'Other')`;
  return `<fieldset><legend>${title}</legend>
  ${p === 'mas' ? '<label><input type="checkbox" name="if_applicable_mas" onclick="applicable(this)"> If Applicable</label>' : ''}
  ${select(`${p}_exam`, 'Examination', exam, p === 'mas' ? '' : `fill('${subject}', groups.${p}[chosen(this)])`)}
  ${school ? text(`${p}_roll`, 'Roll No', 'type="number"') : ''}
  ${select(subject, 'Group/Subject', p === 'mas' ? o.masSubjects : [], other(subject), hidden(`${subject}_other`))}
  ${select(where, 'Board/Institute', place, other(where), hidden(`${where}_other`))}
  ${select(`${p}_result_type`, 'Result', result, `reveal('${p}_result', chosen(this).includes('GPA'))`, hidden(`${p}_result`, 'type="number" min="1" max="5" step="0.01"'))}
  ${select(`${p}_year`, 'Passing Year', years)}${durations.length ? select(`${p}_duration`, 'Course Duration', durations) : ''}</fieldset>`;
};
const job = (i: number) => `<div class="jobExpTemplate">
  ${row(`job[${i}][employment_type]`, 'Employed on', `<select name="job[${i}][employment_type]" class="employment_type" required>${opts(o.employment)}</select>`)}
  ${[['organization', 'Organization'], ['designation', 'Designation/Post'], ['office_address', 'Address']].map(([c, l]) => row(`job[${i}][${c}]`, l, `<input name="job[${i}][${c}]" class="${c}" required>`)).join('')}
  ${row(`job[${i}][job_start_date]`, 'Length of Service', `<input type="date" name="job[${i}][job_start_date]" class="job_start_date" required> to <input type="date" name="job[${i}][job_end_date]" class="job_end_date" required>`)}
  ${i === 0 ? '<label><input type="checkbox" name="job[0][currently_working]" class="currently_working" onclick="working(this)"> Currently Working</label>' : ''}
  ${row(`job[${i}][job_description]`, 'Job Description', `<textarea name="job[${i}][job_description]" class="job_description" maxlength="300" onpaste="return false" required></textarea>`)}</div>`;

const groupsFor = (level: 'ssc' | 'hsc' | 'gra', exams: string[]) => Object.fromEntries(exams.map((e) => [e, subjects(level, e)]));

/** The rules a real page carries. `strict` makes the made-up applicant ineligible. */
const rules = (strict: boolean) => ({
  post_code: 110, post_name: 'Test Officer', short_name: 'TEST', ad_ref_no: strict ? 'Ref: Strict, Dated: 1 November 2026' : 'Ref: Open, Dated: 2 December 2026',
  allowed_dist_list: strict ? '40' : null, allowed_upazila_list: null, disallowed_upazila_list: null,
  // Closes tomorrow, so a reminder is due.
  app_end_time: new Date(Date.now() + 30 * 3600_000).toISOString().slice(0, 19).replace('T', ' '),
  min_age: 18, max_age: strict ? 25 : 32, quota_age: 32, dept_age: 32, age_calculate_date: '2026-11-01', age_calculate_date_covid: null,
  ssc_active: 1, ssc_required: 1, hsc_active: 1, hsc_required: 1, gra_active: 1, gra_required: 1, mas_active: 1, mas_required: 0,
  phd_active: strict ? 1 : 0, phd_required: strict ? 1 : 0, job_exp_active: 1, job_exp_required: 0, min_job_exp_year: strict ? 10 : 0,
});
const page = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Test page</title></head><body>${body}</body></html>`;
/** What Teletalk's later pages are expected to look like. These are guesses until one has been seen. */
const uploadPage = page(`<h1>Upload pictures</h1><form><table><tr><td><label for="p">Photo (300 x 300 pixel, max 100 KB)</label></td><td><input type="file" name="photo" id="p"></td></tr>
<tr><td><label for="s">Signature (300 x 80 pixel, max 60 KB)</label></td><td><input type="file" name="signature" id="s"></td></tr></table></form>`);
const submittedPage = page(`<h1>Application submitted</h1><p>User ID: ABCD1234</p><a href="applicantcopy.php">Download Applicant's Copy</a>
<form method="post" action="copy.php"><input type="hidden" name="key" value="7"><button name="pdf" value="1">Applicant's Copy</button></form>`);
/** Real sites can have several circulars open, listed by reference number. */
const circularsPage = page('<ul id="circulars"><li><label><input type="radio">Ref: Strict, Dated: 1 November 2026</label> <a href="docs/OLD.pdf"><i></i></a></li><li><label><input type="radio">Ref: Open, Dated: 2 December 2026</label> <a href="docs/TEST.pdf"><i></i></a></li></ul>');
const homePage = page('<div class="form-group"><a href="docs/OLD.pdf"><i></i> Advertisement Ref: Strict, Dated: 1 November 2026</a></div> <div class="form-group"><a href="docs/TEST.pdf"><i></i> Advertisement Ref: Open, Dated: 2 December 2026</a></div> <div class="form-group"><a href="docs/general_instructions.pdf">General Instructions</a></div>');
const pdf = (text: string) => new Response(`%PDF-1.4\n%${text}`, { headers: { 'content-type': 'application/pdf' } });

export async function respond(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/docs/TEST.pdf') return pdf('circular');
  if (url.pathname === '/docs/OLD.pdf') return pdf('another circular');
  if (url.pathname === '/copy.php') return (await request.text()) === 'key=7&pdf=1' ? pdf('copy') : new Response('wrong', { status: 400 });
  const html = url.pathname === '/upload.php' ? uploadPage : url.pathname === '/submitted.php' ? submittedPage : url.pathname === '/' ? homePage : url.pathname === '/circulars.php' ? circularsPage : formPage(url.searchParams.has('strict'));
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

const formPage = (strict: boolean) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Test application form</title><style>
  body { font: 14px sans-serif; max-width: 900px; margin: 24px auto; } fieldset { margin: 0 0 16px; border: 1px solid #4a9c6b; }
  legend { background: #4a9c6b; color: #fff; padding: 2px 12px; } .form-group { display: grid; grid-template-columns: 240px 1fr; gap: 12px; margin: 6px 0; }
  .form-group > label { text-align: right; } input:not([type=checkbox]), select, textarea { width: 260px; padding: 5px; } input[type=date] { width: 122px; } [hidden] { display: none; }
</style></head><body><script>
var postInfo = ${JSON.stringify(rules(strict))};
var postEdu = [];
var permDistrictList = [{"div_name":"Dhaka","dist_code":40,"dist_name":"Dhaka"}];
</script><div class="org-details"><h1></h1><h3>Test Office</h3></div><h1>Test application form</h1><p>This is a practice form. Nothing you enter is sent.</p>
<form id="applicationForm" onsubmit="window.submitted = true; return false">
<fieldset><legend>Basic Information</legend>
${[['name', "Applicant's Name"], ['father', "Father's Name"], ['mother', "Mother's Name"]].map(([n, l]) =>
    text(n, l, 'maxlength="50"') + text(`${n}_bn`, `${l} (Bangla)`, `maxlength="50" onchange="if (/[a-z]/i.test(this.value)) alert('Only Bangla')"`)).join('')}
${text('dob', 'Date of Birth', 'type="date" min="1994-11-02" max="2008-11-02"')}
${select('nationality', 'Nationality', ['Bangladeshi'])}${select('religion', 'Religion', o.religion)}${select('gender', 'Gender', o.gender)}
${owned('nid', 'National ID')}${owned('breg', 'Birth Registration')}${owned('passport', 'Passport ID')}
${select('marital_status', 'Marital Status', o.marital, "reveal('spouse_name', chosen(this) === 'Married')", hidden('spouse_name'))}
${text('mobile', 'Mobile Number', 'maxlength="11" onpaste="return false"')}${text('confirm_mobile', 'Confirm Mobile Number', 'maxlength="11" onpaste="return false"')}
${text('email', 'Email', 'type="email"')}${select('quota', 'Quota', o.quota)}${select('dep_status', 'Departmental Status', o.depStatus)}</fieldset>
${address('present', 'Present Address')}
<label><input type="checkbox" name="same_as_present"> Same as Present Address</label>
${address('permanent', 'Permanent Address')}
${level('ssc', 'SSC/Equivalent Level', o.sscExam, o.sscBoard, o.sscResult, true)}
${level('hsc', 'HSC/Equivalent Level', o.hscExam, o.hscBoard, o.hscResult, true)}
${level('gra', 'Graduation/Equivalent Level', o.graExam, o.institutes, o.graResult, false, o.graDuration)}
${level('mas', "Master's/Equivalent Level", o.masExam, o.institutes, o.masResult, false, o.masDuration)}
<fieldset><legend>Job Experience</legend><label><input type="checkbox" name="if_applicable_exp" onclick="applicable(this)"> If Applicable</label>
<button type="button" id="addNewJob" onclick="addJob()">Add new job</button><div id="expSection">${job(0)}</div></fieldset>
<fieldset><legend>Other Qualifications</legend><div class="form-group other_exp"><label for="q1">1) Do you have computer operating skills?<span>*</span></label>
<select name="other_exp[0][value]" id="q1" required>${opts(['Yes', 'No'])}</select></div></fieldset>
${text('captcha', 'Verification Code')}<label><input type="checkbox" name="agree" required> I declare that the information is correct</label>
<p><button>Submit</button></p></form><script>
const upazilas = ${JSON.stringify(o.upazilas)}, groups = ${JSON.stringify({ ssc: groupsFor('ssc', o.sscExam), hsc: groupsFor('hsc', o.hscExam), gra: groupsFor('gra', o.graExam) })};
const alerts = []; window.alert = (m) => alerts.push(m);
const chosen = (s) => s.selectedOptions[0]?.text ?? '';
const fill = (id, list = []) => document.getElementById(id).replaceChildren(new Option('Select', ''), ...list.map((t, i) => new Option(t, t === 'Other' ? '9999' : i + 10)));
function reveal(id, on) { const el = document.getElementById(id); el.hidden = !on; el.required = on; if (!on) el.value = ''; }
function applicable(box) { for (const el of box.closest('fieldset').querySelectorAll('input, select, textarea, button')) if (el !== box) el.disabled = !box.checked; }
function working(box) { const end = box.closest('.jobExpTemplate').querySelector('.job_end_date'); end.disabled = box.checked; if (box.checked) end.valueAsDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); }
function addJob() { const n = document.querySelectorAll('.jobExpTemplate').length; document.getElementById('expSection').insertAdjacentHTML('beforeend', ${JSON.stringify(job(1))}.replaceAll('[1]', '[' + n + ']')); }
document.querySelectorAll('[name^=if_applicable]').forEach(applicable);
</script></body></html>`;
