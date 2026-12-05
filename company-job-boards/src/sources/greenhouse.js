// Greenhouse Job Board API: https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true
import { clean, decodeEntities, htmlToText, toIso } from '../text.js';

export const source = 'greenhouse';
const BASE = 'https://boards-api.greenhouse.io/v1/boards';
export const listUrl = (t) => `${BASE}/${encodeURIComponent(t.slug)}/jobs?content=true`;
export const payUrl = (t, jobId) => `${BASE}/${encodeURIComponent(t.slug)}/jobs/${encodeURIComponent(jobId)}?pay_transparency=true`;

const names = (arr) => (Array.isArray(arr) ? arr.map((x) => clean(x?.name)).filter(Boolean) : []);

export function parseList(body, target) {
    const jobs = Array.isArray(body?.jobs) ? body.jobs : null;
    if (!jobs) return null;
    return jobs.map((j) => {
        const location = clean(typeof j.location === 'string' ? j.location : j.location?.name);
        const offices = names(j.offices);
        const departments = names(j.departments);
        return {
            source,
            company: target.slug,
            companyName: clean(j.company_name),
            jobId: j.id == null ? null : String(j.id),
            title: clean(j.title),
            department: departments[0] ?? clean(typeof j.department === 'string' ? j.department : null),
            team: departments[1] ?? null,
            location,
            allLocations: [...new Set([location, ...offices].filter(Boolean))],
            country: null,
            workplaceType: /\bremote\b/i.test(location ?? '') ? 'remote' : null,
            employmentType: null,
            salary: null,
            postedAt: toIso(j.first_published),
            updatedAt: toIso(j.updated_at),
            jobUrl: clean(j.absolute_url),
            applyUrl: clean(j.absolute_url),
            // Greenhouse returns the description as entity-escaped HTML.
            description: htmlToText(decodeEntities(j.content)),
            language: clean(j.language),
            requisitionId: clean(j.requisition_id),
        };
    });
}

/** pay_input_ranges from the single-job endpoint -> salary object (first range). */
export function parsePay(body) {
    const r = Array.isArray(body?.pay_input_ranges) ? body.pay_input_ranges.find((x) => x?.min_cents != null || x?.max_cents != null) : null;
    if (!r) return null;
    const usd = (c) => (c == null ? null : Math.round(Number(c)) / 100);
    return { min: usd(r.min_cents), max: usd(r.max_cents), currency: clean(r.currency_type), interval: null, summary: clean(r.title) };
}
