import { expect, test } from 'bun:test';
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
