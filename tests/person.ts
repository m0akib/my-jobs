/** A made-up applicant, entered through the profile page the way a person would. */
import type { Page } from './driver.ts';

type Entry = [section: string, label: string, value: string | boolean];
const address = (legend: string): Entry[] => [
  [legend, 'Care of', 'Test Father'], [legend, 'Village, road, house or flat', 'House 1, Road 2'], [legend, 'District', 'Bogura'],
  [legend, 'Upazila or thana', 'Adamdighi'], [legend, 'Post office', 'Adamdighi'], [legend, 'Post code', '5890'],
];
const job = (legend: string, organization: string, start: string): Entry[] => [
  [legend, 'Organization', organization], [legend, 'Designation', 'Officer'], [legend, 'Employment type', 'Private Organization'],
  [legend, 'Office address', 'Dhaka'], [legend, 'Start date', start], [legend, 'What you do or did there', 'Office work'],
];
const entries: Entry[] = [
  ['#personal', 'Your name', 'Test Applicant'], ['#personal', 'Your name in Bangla', 'পরীক্ষা আবেদনকারী'],
  ['#personal', 'Father’s name', 'Test Father'], ['#personal', 'Father’s name in Bangla', 'পরীক্ষা পিতা'],
  ['#personal', 'Mother’s name', 'Test Mother'], ['#personal', 'Mother’s name in Bangla', 'পরীক্ষা মাতা'],
  ['#personal', 'Date of birth', '1999-05-17'], ['#personal', 'Gender', 'Female'], ['#personal', 'Religion', 'Islam'],
  ['#personal', 'Marital status', 'Married'], ['#personal', 'Spouse’s name', 'Test Spouse'],
  ['#personal', 'Quota', 'Not Applicable'], ['#personal', 'Departmental status', 'Not Applicable'],
  ['#contact', 'Mobile number', '01700000000'], ['#contact', 'Email', 'test@example.com'],
  ['#contact', 'Do you have a National ID?', 'Yes'], ['#contact', 'National ID number', '1234567890'],
  ['#contact', 'Do you have a birth registration?', 'No'], ['#contact', 'Do you have a passport?', 'No'],
  ...address('Present address'), ['Permanent address', 'Same as present address', true],
  ['SSC or equivalent', 'Examination', 'S.S.C'], ['SSC or equivalent', 'Group', 'Science'], ['SSC or equivalent', 'Board', 'Rajshahi'],
  ['SSC or equivalent', 'Roll number', '123456'], ['SSC or equivalent', 'Result type', 'GPA(out of 5)'],
  ['SSC or equivalent', 'GPA or CGPA', '4.88'], ['SSC or equivalent', 'Passing year', '2015'],
  ['HSC or equivalent', 'Examination', 'H.S.C'], ['HSC or equivalent', 'Group', 'Science'], ['HSC or equivalent', 'Board', 'Rajshahi'],
  ['HSC or equivalent', 'Roll number', '654321'], ['HSC or equivalent', 'Result type', '1st Division'], ['HSC or equivalent', 'Passing year', '2017'],
  ['Graduation', 'Degree', 'Honors'], ['Graduation', 'Subject', 'Accounting'], ['Graduation', 'University or institute', 'Test University Not Listed'],
  ['Graduation', 'Result type', 'CGPA(out of 4)'], ['Graduation', 'GPA or CGPA', '3.52'], ['Graduation', 'Passing year', '2021'],
  ['Graduation', 'Course duration', '04 Years'],
  ['Master’s', 'I have a master’s degree', true], ['Master’s', 'Degree', 'M.B.A'], ['Master’s', 'Subject', 'Accounting'],
  ['Master’s', 'University or institute', 'ASA University Bangladesh'], ['Master’s', 'Result type', 'CGPA(out of 4)'],
  ['Master’s', 'GPA or CGPA', '3.7'], ['Master’s', 'Passing year', '2023'], ['Master’s', 'Course duration', '02 Years'],
  ['#experience', '+', true], ...job('Job 1', 'Old Company', '2021-06-01'), ['Job 1', 'End date', '2022-12-31'],
  ['#experience', '+', true], ...job('Job 2', 'New Company', '2023-01-01'), ['Job 2', 'I work here now', true],
];

/** Only fills fields a person could see, so a wrongly hidden field fails here. */
export async function enter(page: Page) {
  await page.run(`(() => {
    const clean = (el) => el.textContent.replace(' optional', '').trim();
    for (const [where, label, value] of ${JSON.stringify(entries)}) {
      const area = where[0] === '#' ? document.querySelector(where) : [...document.querySelectorAll('legend')].find((l) => clean(l) === where)?.parentElement;
      if (!area) throw new Error('No section ' + where);
      if (label === '+') { area.querySelector('#add-job').click(); continue; }
      const caption = [...area.querySelectorAll('label')].find((l) => clean(l) === label && l.getClientRects().length);
      if (!caption) throw new Error('No visible field ' + where + ' / ' + label);
      const el = caption.control;
      if (value === true) { el.click(); continue; }
      el.focus();
      el.value = value;
      if (el.value !== value) throw new Error(label + ' does not offer ' + value);
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      el.blur();
    }
  })()`);
  for (let i = 0; i < 50; i++) {
    if (await page.run(`document.getElementById('status').textContent`) === 'All changes saved') return;
    await Bun.sleep(100);
  }
  throw new Error('The profile was not saved');
}
