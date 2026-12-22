import data from '../data/teletalk-options.json';

export interface Address { careOf: string; village: string; district: string; upazila: string; post: string; postcode: string }
/** subject is the group for SSC/HSC; place is the board for SSC/HSC and the institute above that. */
export interface Education {
  enabled: boolean; exam: string; subject: string; place: string; roll: string;
  resultType: string; result: string; year: string; duration: string;
}
export interface Job {
  type: string; organization: string; designation: string; address: string;
  start: string; end: string; current: boolean; salary: string; description: string;
}
export interface Profile {
  version: 1;
  personal: {
    name: string; nameBn: string; father: string; fatherBn: string; mother: string; motherBn: string;
    dob: string; nationality: string; religion: string; gender: string; marital: string; spouse: string;
    hasNid: string; nid: string; hasBreg: string; breg: string; hasPassport: string; passport: string;
    mobile: string; email: string; quota: string; quotaDetails: string; dictation: string; depStatus: string;
  };
  present: Address;
  permanentSame: boolean;
  permanent: Address;
  ssc: Education; hsc: Education; gra: Education; mas: Education;
  jobs: Job[];
}
/** Question text -> control (the last part of its name) -> answer. */
export type Answers = Record<string, Record<string, string>>;
export type Level = 'ssc' | 'hsc' | 'gra' | 'mas';

const address = (): Address => ({ careOf: '', village: '', district: '', upazila: '', post: '', postcode: '' });
const education = (enabled: boolean): Education => ({
  enabled, exam: '', subject: '', place: '', roll: '', resultType: '', result: '', year: '', duration: '',
});
export const emptyJob = (): Job => ({
  type: '', organization: '', designation: '', address: '', start: '', end: '', current: false, salary: '', description: '',
});
export const emptyProfile = (): Profile => ({
  version: 1,
  personal: {
    name: '', nameBn: '', father: '', fatherBn: '', mother: '', motherBn: '', dob: '', nationality: 'Bangladeshi',
    religion: '', gender: '', marital: '', spouse: '', hasNid: '', nid: '', hasBreg: '', breg: '', hasPassport: '',
    passport: '', mobile: '', email: '', quota: '', quotaDetails: '', dictation: '', depStatus: '',
  },
  present: address(), permanentSame: false, permanent: address(),
  ssc: education(true), hsc: education(true), gra: education(true), mas: education(false),
  jobs: [],
});

/** Copies only known keys with the right type, so an old or edited file can't break the page. */
function merge<T>(base: T, raw: unknown): T {
  if (typeof base !== 'object' || base === null) return typeof raw === typeof base ? (raw as T) : base;
  if (typeof raw !== 'object' || raw === null) return base;
  const out = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(out)) out[key] = merge(out[key], (raw as Record<string, unknown>)[key]);
  return out as T;
}
export function readProfile(raw: unknown): Profile {
  const { jobs: _, ...base } = emptyProfile();
  const jobs = (raw as Profile | undefined)?.jobs;
  return { ...merge(base, raw), version: 1, jobs: Array.isArray(jobs) ? jobs.map((j) => merge(emptyJob(), j)) : [] };
}
export function readAnswers(raw: unknown): Answers {
  const out: Answers = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [question, parts] of Object.entries(raw)) {
    if (typeof parts !== 'object' || parts === null) continue;
    out[question] = Object.fromEntries(Object.entries(parts).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  }
  return out;
}

export const isGpa = (resultType: string) => /gpa/i.test(resultType);
export const needsQuotaDetails = (quota: string) => /freedom fighter|birangana|ethnic/i.test(quota);
export const isBangla = (s: string) => /^[\p{Script=Bengali}\s\-.\/,;:()।\u{200c}]*$/u.test(s);

export function subjectsFor(level: Level, exam: string): string[] {
  const pick = (groups: Record<string, string[]>, byExam: Record<string, string>, other: string) =>
    exam ? (groups[byExam[exam] ?? other] ?? []) : [];
  if (level === 'ssc') return pick(data.sscGroups, { 'S.S.C Vocational': 'V', 'Dakhil Vocational': 'V' }, 'G');
  if (level === 'hsc') return pick(data.hscGroups, {
    'Diploma-in-Engineering': 'T', 'Diploma in Medical Technology': 'M', 'Diploma in Pharmacy': 'M', 'H.S.C Vocational': 'V',
  }, 'G');
  if (level === 'gra') return pick(data.graSubjects, {
    'B.Sc Engineering': 'E', 'B.Sc in Agricultural Science': 'A', 'M.B.B.S./B.D.S': 'M', 'Pass Course': 'P', Fazil: 'F', 'B.B.A': 'B',
  }, 'G');
  return data.masSubjects;
}
export { data as options };
