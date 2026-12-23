import type { Level, Profile } from '../profile/schema.ts';
import { addDays, between, instant, localNow, show } from './dates.ts';
import { normalize } from './match.ts';

/** The rules a Teletalk page carries about its post. */
export interface Post {
  code: string; name: string; organization: string; reference: string; closes: string;
  minAge: number; maxAge: number; quotaAge: number; departmentAge: number; ageOn: string; ageOnRelaxed: string;
  required: string[]; experienceRequired: boolean; experienceYears: number;
  /** Permanent districts and upazilas that may apply. Null means anywhere. */
  districts: string[] | null; upazilas: string[] | null; blockedUpazilas: string[];
  extraRules: boolean;
}
export interface Eligibility { problems: string[]; notes: string[] }

const LEVELS: Record<Level, string> = { ssc: 'SSC', hsc: 'HSC', gra: 'a graduation degree', mas: 'a master’s degree' };
const OTHER_LEVELS: Record<string, string> = { jsc: 'JSC', mph: 'an MPhil', phd: 'a PhD' };

export function eligibility(post: Post, profile: Profile, now = new Date()): Eligibility {
  const problems: string[] = [];
  const notes: string[] = [];
  if (post.closes && instant(post.closes) < now) problems.push(`Applications closed on ${show(post.closes)}.`);
  age(post, profile, problems, notes);

  const home = profile.permanentSame ? profile.present : profile.permanent;
  const listed = (list: string[], name: string) => list.some((x) => normalize(x) === normalize(name));
  if (post.districts) {
    if (!home.district) notes.push('Add your permanent district to check it against this post.');
    else if (!listed(post.districts, home.district)) problems.push(`People from ${home.district} can’t apply for this post.`);
  }
  if (home.upazila && ((post.upazilas && !listed(post.upazilas, home.upazila)) || listed(post.blockedUpazilas, home.upazila))) {
    problems.push(`People from ${home.upazila} can’t apply for this post.`);
  }

  for (const level of post.required) {
    if (level in LEVELS) {
      const e = profile[level as Level];
      if (!e.enabled || !e.exam) problems.push(`This post needs ${LEVELS[level as Level]}, which isn’t in your profile.`);
    } else notes.push(`This post needs ${OTHER_LEVELS[level] ?? level}. Fill that part yourself.`);
  }
  if (post.experienceRequired && !profile.jobs.length) problems.push('This post needs job experience, and your profile has none.');
  else if (post.experienceYears) {
    const today = localNow(now).slice(0, 10);
    const days = profile.jobs.reduce((sum, j) => {
      const end = j.current ? today : j.end;
      return j.start && end ? sum + (Date.parse(end) - Date.parse(j.start)) / 86400_000 + 1 : sum;
    }, 0);
    if (days < post.experienceYears * 365) problems.push(`This post needs ${post.experienceYears} years of experience. Your jobs add up to about ${(days / 365.25).toFixed(1)}.`);
  }
  // Teletalk refuses these when you submit.
  for (const job of profile.jobs) {
    if (!job.start) continue;
    const startYear = Number(addDays(job.start, -1).slice(0, 4));
    const late = (['ssc', 'hsc', 'gra'] as const).findLast((l) => profile[l].enabled && Number(profile[l].year) > startYear);
    if (late) problems.push(`Your job at ${job.organization || 'one employer'} starts before you passed ${{ ssc: 'SSC', hsc: 'HSC', gra: 'graduation' }[late]}. Teletalk doesn’t accept that.`);
  }
  if (post.extraRules) notes.push('This post has extra education rules. Read them in the circular.');
  return { problems, notes };
}

function age(post: Post, { personal: p }: Profile, problems: string[], notes: string[]) {
  if (!post.ageOn || !post.maxAge) return;
  if (!p.dob) return void notes.push('Add your date of birth to check the age limit.');
  // Same rules as Teletalk's own check, which counts the birthday itself as a full day.
  const born = addDays(p.dob, -1);
  let limit = post.maxAge;
  if (/freedom fighter|birangana|physically/i.test(p.quota)) limit = post.quotaAge || limit;
  if (/departmental candidate/i.test(p.depStatus)) limit = Math.max(limit, post.departmentAge);
  const over = (on: string) => {
    const a = between(born, on);
    return a.years > limit || (a.years === limit && (a.months > 0 || a.days > 0));
  };
  const a = between(born, post.ageOn);
  const text = `You were ${a.years} years, ${a.months} months and ${a.days} days old on ${show(post.ageOn)}.`;
  if (a.years < post.minAge) problems.push(`${text} The minimum is ${post.minAge}.`);
  else if (over(post.ageOn)) {
    if (post.ageOnRelaxed && limit <= post.quotaAge && !over(post.ageOnRelaxed)) notes.push(`You are within the age limit because of the relaxed date, ${show(post.ageOnRelaxed)}.`);
    else problems.push(`${text} The limit is ${limit}.`);
  }
}
