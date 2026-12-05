// The read loop. Knows nothing about Apify or HTTP: it is handed a JSON fetcher and a sink,
// so the same code runs in tests (fixtures + fake sink) and in production (fetch + Actor.charge).
import * as greenhouse from './sources/greenhouse.js';
import * as lever from './sources/lever.js';
import * as ashby from './sources/ashby.js';
import { redactContacts } from './text.js';

const ADAPTERS = { greenhouse, lever, ashby };
const DETECT_ORDER = ['greenhouse', 'lever', 'ashby'];
const MAX_LEVER_PAGES = 200;

/** Read one whole board. Returns { status, jobs } where status is ok | not-found | error. */
async function readBoard(target, fetchJson) {
    const adapter = ADAPTERS[target.source];
    if (target.source !== 'lever') {
        const res = await fetchJson(adapter.listUrl(target));
        if (res.status === 404) return { status: 'not-found', jobs: [] };
        const jobs = res.status === 200 ? adapter.parseList(res.body, target) : null;
        return jobs ? { status: 'ok', jobs } : { status: 'error', detail: `HTTP ${res.status}`, jobs: [] };
    }
    const all = [];
    const seen = new Set();
    for (let page = 0; page < MAX_LEVER_PAGES; page++) {
        const res = await fetchJson(adapter.listUrl(target, page * adapter.PAGE));
        if (res.status === 404) return { status: page === 0 ? 'not-found' : 'ok', jobs: all };
        const jobs = res.status === 200 ? adapter.parseList(res.body, target) : null;
        if (!jobs) return all.length ? { status: 'ok', partial: true, jobs: all } : { status: 'error', detail: `HTTP ${res.status}`, jobs: [] };
        const fresh = jobs.filter((j) => !seen.has(j.jobId));
        fresh.forEach((j) => seen.add(j.jobId));
        all.push(...fresh);
        if (jobs.length < adapter.PAGE || !fresh.length) break;
    }
    return { status: 'ok', jobs: all };
}

export function matches(job, config) {
    const has = (hay, words) => !words.length || words.some((w) => (hay ?? '').toLowerCase().includes(w));
    if (!has(job.title, config.titleKeywords)) return false;
    if (!has([job.location, ...job.allLocations, job.country].filter(Boolean).join(' | '), config.locationKeywords)) return false;
    if (config.remoteOnly && job.workplaceType !== 'remote' && job.remoteFlag !== true) return false;
    if (config.postedSince) {
        const when = (job.postedAt ?? job.updatedAt ?? '').slice(0, 10);
        if (!when || when < config.postedSince) return false;
    }
    return true;
}

export function toOutput(job, config, scrapedAt) {
    const s = job.salary ?? {};
    let description = config.includeDescription ? job.description : null;
    if (description && config.redactContacts) description = redactContacts(description);
    return {
        source: job.source,
        company: job.company,
        companyName: job.companyName,
        jobId: job.jobId,
        title: job.title,
        department: job.department,
        team: job.team,
        location: job.location,
        allLocations: job.allLocations,
        country: job.country,
        workplaceType: job.workplaceType,
        employmentType: job.employmentType,
        salaryMin: s.min ?? null,
        salaryMax: s.max ?? null,
        salaryCurrency: s.currency ?? null,
        salaryInterval: s.interval ?? null,
        salarySummary: s.summary ?? null,
        postedAt: job.postedAt,
        updatedAt: job.updatedAt,
        jobUrl: job.jobUrl,
        applyUrl: job.applyUrl,
        description,
        language: job.language,
        requisitionId: job.requisitionId,
        scrapedAt,
    };
}

/**
 * @param config    output of normalizeInput()
 * @param fetchJson async (url) => { status, body }   (body already parsed, or null)
 * @param sink      { pushJobs(items) -> { accepted, limitReached } }
 */
export async function runScrape({ config, fetchJson, sink, log = console, now = () => new Date() }) {
    const report = [];
    let stop = false;

    for (const target of config.targets) {
        const entry = { input: target.slug, source: target.source, found: 0, matched: 0, jobs: 0, status: 'ok' };
        report.push(entry);
        if (stop) { entry.status = 'skipped-budget'; continue; }

        let board = null;
        let resolved = target;
        try {
            for (const source of target.source ? [target.source] : DETECT_ORDER) {
                resolved = { ...target, source };
                board = await readBoard(resolved, fetchJson);
                // When detecting, an empty or missing board on one platform means "try the next one".
                if (target.source || (board.status === 'ok' && board.jobs.length)) break;
            }
        } catch (err) {
            board = { status: 'error', detail: String(err?.message ?? err), jobs: [] };
        }
        entry.source = board.status === 'ok' && (target.source || board.jobs.length) ? resolved.source : target.source;
        entry.found = board.jobs.length;
        if (board.status !== 'ok') { entry.status = board.status; if (board.detail) entry.detail = board.detail; }
        else if (!board.jobs.length) entry.status = target.source ? 'empty' : 'not-found';
        if (board.partial) entry.detail = 'later pages failed; partial board';

        let picked = board.jobs.filter((j) => j.jobId && j.title && matches(j, config));
        entry.matched = picked.length;
        if (config.maxJobsPerCompany) picked = picked.slice(0, config.maxJobsPerCompany);

        if (picked.length && resolved.source === 'greenhouse' && config.includeGreenhousePay) {
            for (const job of picked) {
                try {
                    const res = await fetchJson(greenhouse.payUrl(resolved, job.jobId));
                    if (res.status === 200) job.salary = greenhouse.parsePay(res.body);
                } catch { /* pay is optional; keep the job */ }
            }
        }

        if (picked.length) {
            const scrapedAt = now().toISOString();
            const r = await sink.pushJobs(picked.map((j) => toOutput(j, config, scrapedAt)));
            entry.jobs = r.accepted;
            if (r.limitReached) { stop = true; entry.status = 'budget-reached'; }
        }
        log.info(`${entry.source ?? '?'}:${target.slug} -> ${entry.jobs} jobs (${entry.found} on board), ${entry.status}`);
    }
    return report;
}
