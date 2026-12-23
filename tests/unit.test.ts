import { expect, test } from 'bun:test';
import { bySoonest, emptyApplication, nextStep, readApplications } from '../src/core/applications.ts';
import { asPdf, fileName } from '../src/core/documents.ts';
import { addDays, between, localNow, show, timeLeft } from '../src/core/dates.ts';
import { eligibility, type Post } from '../src/core/eligibility.ts';
import { whitenPhoto, whitenSignature } from '../src/core/image.ts';
import { findOption, normalize } from '../src/core/match.ts';
import { emptyProfile, isBangla, options, readProfile, subjectsFor } from '../src/profile/schema.ts';

const list = (...texts: string[]) => ['Select', ...texts].map((text, i) => ({ text, value: i ? String(i) : '' }));

test('matches despite punctuation, case and older spellings', () => {
  expect(findOption(list('S.S.C', 'Dakhil'), 'SSC')).toBe(1);
  expect(findOption(list('Science & Technology'), 'science and technology')).toBe(1);
  expect(findOption(list('Barisal', 'Comilla'), 'Cumilla')).toBe(2);
});
test('does not guess', () => {
  expect(findOption(list('Dhaka', 'Dhaka North'), 'Dhak')).toBe(-1);
  expect(findOption(list('B.A', 'BA'), 'b a')).toBe(-1);
  expect(findOption(list('Dhaka'), 'Select')).toBe(-1);
  expect(findOption(list('...'), '')).toBe(-1);
  expect(normalize('3+ Years')).not.toBe(normalize('03 Years'));
});
test('Bangla check accepts names and rejects Latin letters', () => {
  expect(isBangla('মোঃ রহিম উদ্দিন')).toBe(true);
  expect(isBangla('রহিম Uddin')).toBe(false);
});
test('subjects follow the exam', () => {
  expect(subjectsFor('ssc', 'S.S.C')).toContain('Science');
  expect(subjectsFor('ssc', '')).toEqual([]);
  for (const exam of options.graExam) expect(subjectsFor('gra', exam).length).toBeGreaterThan(1);
});
test('a damaged saved profile still loads', () => {
  expect(readProfile(undefined)).toEqual(emptyProfile());
  const p = readProfile({ personal: { name: 'A', mobile: 5 }, jobs: [{ organization: 'X' }, null], extra: 1 });
  expect(p.personal.name).toBe('A');
  expect(p.personal.mobile).toBe('');
  expect(p.jobs.map((j) => j.organization)).toEqual(['X', '']);
});

const post: Post = {
  code: '1', name: 'Officer', organization: 'Office', reference: '', closes: '2026-12-23T20:00', minAge: 18, maxAge: 32, quotaAge: 40, departmentAge: 35,
  ageOn: '2026-11-01', ageOnRelaxed: '', required: ['ssc'], experienceRequired: false, experienceYears: 0,
  districts: null, upazilas: null, blockedUpazilas: [], extraRules: false,
};
const early = new Date('2026-12-01T00:00:00Z');
const person = (change: (p: ReturnType<typeof emptyProfile>) => void = () => {}) => {
  const p = emptyProfile();
  p.personal.dob = '1999-05-17';
  p.ssc.exam = 'S.S.C';
  p.ssc.year = '2015';
  p.present.district = 'Bogura';
  p.permanentSame = true;
  change(p);
  return p;
};
const problems = (p: ReturnType<typeof emptyProfile>, o: Partial<Post> = {}, now = early) => eligibility({ ...post, ...o }, p, now).problems;

test('age limit is exact to the day and follows quotas', () => {
  expect(problems(person())).toEqual([]);
  // 32 on 1 November counts as one day over, as on Teletalk.
  expect(problems(person((p) => { p.personal.dob = '1994-11-02'; }))).toEqual([]);
  expect(problems(person((p) => { p.personal.dob = '1994-11-01'; }))[0]).toContain('The limit is 32');
  expect(problems(person((p) => { p.personal.dob = '1994-11-01'; p.personal.quota = 'Physically Challenged'; }))).toEqual([]);
  expect(problems(person((p) => { p.personal.dob = '1993-01-01'; p.personal.depStatus = 'Departmental Candidate'; }))).toEqual([]);
  expect(problems(person((p) => { p.personal.dob = '2010-01-01'; }))[0]).toContain('The minimum is 18');
});
test('closing time, district, education and experience', () => {
  expect(problems(person(), {}, new Date('2026-12-23T13:59:00Z'))).toEqual([]);
  expect(problems(person(), {}, new Date('2026-12-23T14:01:00Z'))[0]).toContain('Applications closed on 23 December 2026, 8:00');
  expect(problems(person(), { districts: ['Bogra'] })).toEqual([]);
  expect(problems(person(), { districts: ['Dhaka'] })).toHaveLength(1);
  expect(problems(person(), { required: ['ssc', 'gra'] })[0]).toContain('a graduation degree');
  expect(problems(person(), { experienceYears: 2 })[0]).toContain('needs 2 years');
  expect(eligibility({ ...post, required: ['phd'], extraRules: true }, person(), early).notes).toHaveLength(2);
});
test('missing details are notes, not problems', () => {
  const result = eligibility({ ...post, required: [], districts: ['Dhaka'] }, emptyProfile(), early);
  expect(result.problems).toEqual([]);
  expect(result.notes).toHaveLength(2);
});
test('dates across month ends, leap days and midnight in Dhaka', () => {
  expect(between('2000-01-31', '2000-02-29')).toEqual({ years: 0, months: 1, days: 0 });
  expect(between('2000-02-29', '2001-02-28')).toEqual({ years: 1, months: 0, days: 0 });
  expect(between('1999-12-31', '2000-01-01')).toEqual({ years: 0, months: 0, days: 1 });
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  expect(localNow(new Date('2026-12-23T18:30:00Z'))).toBe('2026-12-24T00:30');
  expect(show('2026-12-23')).toBe('23 December 2026');
});
test('next steps and their order', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const a = { ...emptyApplication('a'), deadline: '2026-12-23T20:00' };
  expect(nextStep(a, now)).toMatchObject({ soon: true, late: false });
  expect(nextStep(a, new Date('2026-12-24T00:00:00Z'))).toMatchObject({ soon: false, late: true });
  const b = { ...emptyApplication('b'), status: 'submitted' as const, payBy: '2026-12-22' };
  const done = { ...emptyApplication('c'), status: 'done' as const };
  expect(bySoonest([done, a, b], now).map((x) => x.id)).toEqual(['b', 'a', 'c']);
});
test('damaged or unsafe application data is cleaned', () => {
  const [a, ...rest] = readApplications([{ id: 'x', url: 'javascript:alert(1)', status: 'odd', userId: 5 }, null, {}]);
  expect([a.url, a.status, a.userId, rest.length]).toEqual(['', 'filled', '', 0]);
});
test('whitening clears the wall but keeps the person and the ink', () => {
  const size = 40;
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const inside = x > 10 && x < 30 && y > 12;
    // The inner patch matches the wall but is enclosed, like a pale shirt.
    const shirt = x > 17 && x < 23 && y > 20 && y < 30;
    px.set(inside && !shirt ? [60, 40, 30, 255] : [180 + (y >> 2), 190, 200, 255], (y * size + x) * 4);
  }
  whitenPhoto(px, size, size, 36);
  const at = (x: number, y: number) => px[(y * size + x) * 4];
  expect([at(2, 2), at(38, 20)]).toEqual([255, 255]);
  expect(at(14, 30)).toBe(60);
  expect(at(20, 25)).toBeLessThan(200);
  const ink = new Uint8ClampedArray([210, 210, 210, 255, 50, 50, 90, 255]);
  whitenSignature(ink, 165);
  expect(ink[0]).toBe(255);
  expect(ink[4]).toBeLessThan(40);
});

test('document names are readable and safe', () => {
  const app = { ...emptyApplication('ndr.teletalk.com.bd|110|x'), post: 'Assistant Director', organization: 'Prime Minister’s Office (NDR)', userId: 'AB12CD34' };
  expect(fileName(app, 'circular')).toBe('NDR - Assistant Director - Circular.pdf');
  expect(fileName(app, 'copy')).toBe('NDR - Assistant Director - Applicant copy - AB12CD34.pdf');
  expect(fileName({ ...emptyApplication('u'), post: 'NDR' }, 'admit')).toBe('NDR - Admit card.pdf');
  expect(fileName({ ...emptyApplication('u'), post: '../a:b/c?', organization: 'X' }, 'circular')).toBe('X - .. a b c - Circular.pdf');
});
test('only real PDFs are stored', async () => {
  expect((await asPdf(new Blob(['%PDF-1.7 x'], { type: 'text/html' })))?.type).toBe('application/pdf');
  expect(await asPdf(new Blob(['<html>login</html>'], { type: 'application/pdf' }))).toBeNull();
});
test('time left', () => {
  const now = new Date('2026-12-23T08:00:00Z');
  const at = (h: number) => timeLeft(new Date(now.getTime() + h * 3600_000), now);
  expect([at(0.5), at(1), at(47), at(72), at(-1)]).toEqual(['less than an hour left', '1 hour left', '47 hours left', '3 days left', '']);
});
