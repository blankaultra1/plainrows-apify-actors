// The search loop. No SDK and no HTTP in here: it is handed a POST function and a sink,
// so tests run it on fixtures and production runs it against the live API with charging.
import { SEARCH_URL, PAGE_SIZE, buildBody, toAward } from './usaspending.js';

/**
 * @param config   output of normalizeInput()
 * @param postJson async (url, body) => { status, body }
 * @param sink     { pushAwards(items) -> { accepted, limitReached } }
 */
export async function runSearch({ config, postJson, sink, log = console, now = () => new Date() }) {
    const report = { status: 'ok', pages: 0, awards: 0, wideFields: true, hitApiCap: false };
    const seen = new Set();
    let wide = true;

    for (let page = 1; report.awards < config.maxAwards; page++) {
        let res;
        try {
            res = await postJson(SEARCH_URL, buildBody(config, page, wide));
            // Some column names are not valid for every award group; fall back to the core columns once.
            if (res.status === 400 && wide && page === 1) {
                wide = false; report.wideFields = false;
                res = await postJson(SEARCH_URL, buildBody(config, page, wide));
            }
        } catch (err) {
            report.status = report.awards ? 'partial' : 'error'; report.detail = String(err?.message ?? err); break;
        }
        if (res.status === 422 || (res.status === 400 && page > 1)) { report.hitApiCap = true; break; } // paged past what the API serves
        if (res.status !== 200 || !Array.isArray(res.body?.results)) {
            report.status = report.awards ? 'partial' : 'error';
            report.detail = `HTTP ${res.status}${res.body?.detail ? `: ${String(res.body.detail).slice(0, 200)}` : ''}`;
            break;
        }
        report.pages++;
        const scrapedAt = now().toISOString();
        const fresh = [];
        for (const row of res.body.results) {
            const award = toAward(row, config.awardGroup, scrapedAt);
            const key = award.awardUrl ?? `${award.awardId}|${award.recipientName}|${award.startDate}`;
            if (!award.awardId || seen.has(key)) continue;
            seen.add(key);
            fresh.push(award);
        }
        const items = fresh.slice(0, config.maxAwards - report.awards);
        if (items.length) {
            const r = await sink.pushAwards(items);
            report.awards += r.accepted;
            if (r.limitReached) { report.status = 'budget-reached'; break; }
        }
        const hasNext = res.body.page_metadata?.hasNext === true;
        if (!hasNext || res.body.results.length < PAGE_SIZE || !fresh.length) break;
    }
    if (report.status === 'ok' && report.awards === 0) report.status = 'no-results';
    log.info(`usaspending ${config.awardGroup} ${config.dateFrom}..${config.dateTo} -> ${report.awards} awards, ${report.pages} pages, ${report.status}`);
    return report;
}
