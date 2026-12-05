// Lever Postings API: https://api.lever.co/v0/postings/{site}?mode=json (EU sites: api.eu.lever.co)
import { clean, htmlToText, toIso } from '../text.js';

export const source = 'lever';
export const PAGE = 100;
export const listUrl = (t, skip = 0) => `https://api.${t.region === 'eu' ? 'eu.' : ''}lever.co/v0/postings/${encodeURIComponent(t.slug)}?mode=json&skip=${skip}&limit=${PAGE}`;

const WORKPLACE = { remote: 'remote', hybrid: 'hybrid', 'on-site': 'onsite', onsite: 'onsite' };
const INTERVAL = [[/year/i, 'year'], [/month/i, 'month'], [/week/i, 'week'], [/day/i, 'day'], [/hour/i, 'hour']];

export function parseList(body, target) {
    if (!Array.isArray(body)) return null;
    return body.map((p) => {
        const c = p.categories ?? {};
        const location = clean(c.location);
        const s = p.salaryRange;
        const parts = [p.descriptionPlain ?? htmlToText(p.description)];
        for (const l of p.lists ?? []) parts.push(`${clean(l?.text) ?? ''}\n${htmlToText(l?.content) ?? ''}`.trim());
        parts.push(p.additionalPlain ?? htmlToText(p.additional));
        return {
            source,
            company: target.slug,
            companyName: null,
            jobId: p.id == null ? null : String(p.id),
            title: clean(p.text),
            department: clean(c.department),
            team: clean(c.team),
            location,
            allLocations: [...new Set([location, ...(Array.isArray(c.allLocations) ? c.allLocations.map(clean) : [])].filter(Boolean))],
            country: clean(p.country),
            workplaceType: WORKPLACE[String(p.workplaceType ?? '').toLowerCase()] ?? null,
            employmentType: clean(c.commitment),
            salary: s && (s.min != null || s.max != null)
                ? { min: s.min ?? null, max: s.max ?? null, currency: clean(s.currency), interval: INTERVAL.find(([re]) => re.test(s.interval ?? ''))?.[1] ?? clean(s.interval), summary: clean(p.salaryDescriptionPlain) }
                : null,
            postedAt: toIso(p.createdAt),
            updatedAt: null,
            jobUrl: clean(p.hostedUrl),
            applyUrl: clean(p.applyUrl),
            description: parts.map((x) => (x ?? '').trim()).filter(Boolean).join('\n\n') || null,
            language: null,
            requisitionId: null,
        };
    });
}
