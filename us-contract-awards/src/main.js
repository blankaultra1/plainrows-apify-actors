import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { Actor, log } from 'apify';
import { normalizeInput } from './input.js';
import { runSearch } from './pipeline.js';

await Actor.init();

const config = normalizeInput((await Actor.getInput()) ?? {});
for (const e of config.errors) log.warning(e);
if (config.shortKeywords.length) log.warning(`Keywords under 3 characters are ignored by the search: ${config.shortKeywords.join(', ')}`);

const charging = Actor.getChargingManager();
const room = () => charging.calculateMaxEventChargeCountWithinLimit('award');

// Charge only for rows actually written, and never write past the user's spending limit.
const sink = {
    async pushAwards(items) {
        const allowed = Math.min(items.length, room());
        if (allowed > 0) await Actor.pushData(items.slice(0, allowed), 'award');
        return { accepted: allowed, limitReached: allowed < items.length || room() <= 0 };
    },
};

// Local-only test hook: serve saved API pages instead of calling the live API. Ignored on the Apify platform.
const fixtureDir = !Actor.isAtHome() && process.env.AWARDS_FIXTURE_DIR;
let lastCall = 0;
const MIN_GAP_MS = 400; // at most ~2.5 requests a second to the government API

async function postJson(url, body) {
    if (fixtureDir) {
        try { return { status: 200, body: JSON.parse(await readFile(`${fixtureDir}/page${body.page}.json`, 'utf8')) }; } catch { return { status: 200, body: { results: [], page_metadata: { hasNext: false } } }; }
    }
    for (let attempt = 0; ; attempt++) {
        const wait = lastCall + MIN_GAP_MS - Date.now();
        if (wait > 0) await sleep(wait);
        lastCall = Date.now();
        let res;
        try {
            res = await fetch(url, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'us-contract-awards-actor/0.1 (+https://apify.com)' },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(90000),
            });
        } catch (err) {
            if (attempt >= 2) throw err;
            await sleep(1500 * 2 ** attempt);
            continue;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
            const retryAfter = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
            await sleep(Number.isFinite(retryAfter) ? Math.min(retryAfter, 30) * 1000 : 2500 * 2 ** attempt);
            continue;
        }
        let parsed = null;
        try { parsed = await res.json(); } catch { parsed = null; }
        return { status: res.status, body: parsed };
    }
}

const report = await runSearch({ config, postJson, sink, log });
await Actor.setValue('RUN_REPORT', { ...report, search: { awardGroup: config.awardGroup, dateFrom: config.dateFrom, dateTo: config.dateTo } });

if (report.status === 'error') await Actor.fail(`The award search failed (${report.detail ?? 'no detail'}). Nothing was charged.`);
await Actor.exit(report.awards ? `Returned ${report.awards} awards.` : 'No awards matched this search.');
