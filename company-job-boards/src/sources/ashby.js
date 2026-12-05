// Ashby Job Postings API: https://api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true
import { clean, htmlToText, toIso } from '../text.js';

export const source = 'ashby';
export const listUrl = (t) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(t.slug)}?includeCompensation=true`;

const WORKPLACE = { remote: 'remote', hybrid: 'hybrid', onsite: 'onsite' };
const EMPLOYMENT = { FullTime: 'Full-time', PartTime: 'Part-time', Intern: 'Internship', Contract: 'Contract', Temporary: 'Temporary' };
const INTERVAL = [[/year/i, 'year'], [/month/i, 'month'], [/week/i, 'week'], [/day/i, 'day'], [/hour/i, 'hour']];

export function parseList(body, target) {
    const jobs = Array.isArray(body?.jobs) ? body.jobs : null;
    if (!jobs) return null;
    return jobs.filter((j) => j.isListed !== false).map((j) => {
        const location = clean(j.location);
        const comp = j.compensation ?? null;
        const pay = (comp?.summaryComponents ?? []).find((x) => x?.compensationType === 'Salary' && (x.minValue != null || x.maxValue != null));
        const workplace = WORKPLACE[String(j.workplaceType ?? '').toLowerCase()] ?? (j.isRemote === true ? 'remote' : null);
        return {
            source,
            company: target.slug,
            companyName: null,
            jobId: j.id == null ? null : String(j.id),
            title: clean(j.title),
            department: clean(j.department),
            team: clean(j.team),
            location,
            allLocations: [...new Set([location, ...(j.secondaryLocations ?? []).map((s) => clean(s?.location))].filter(Boolean))],
            country: clean(j.address?.postalAddress?.addressCountry),
            workplaceType: workplace,
            remoteFlag: j.isRemote === true,
            employmentType: EMPLOYMENT[j.employmentType] ?? clean(j.employmentType),
            salary: pay || comp?.compensationTierSummary
                ? {
                    min: pay?.minValue ?? null,
                    max: pay?.maxValue ?? null,
                    currency: clean(pay?.currencyCode),
                    interval: INTERVAL.find(([re]) => re.test(pay?.interval ?? ''))?.[1] ?? null,
                    summary: clean(comp?.compensationTierSummary ?? comp?.scrapeableCompensationSalarySummary),
                }
                : null,
            postedAt: toIso(j.publishedAt),
            updatedAt: null,
            jobUrl: clean(j.jobUrl),
            applyUrl: clean(j.applyUrl),
            description: j.descriptionPlain?.trim() || htmlToText(j.descriptionHtml),
            language: null,
            requisitionId: null,
        };
    });
}
