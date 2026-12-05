import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { Actor, log } from 'apify';
import { normalizeInput } from './input.js';
import { runScrape } from './pipeline.js';

await Actor.init();

const config = normalizeInput((await Actor.getInput()) ?? {});
for (const e of config.errors) log.warning(e);
if (!config.targets.length) await Actor.fail('No valid companies in the input.');

const charging = Actor.getChargingManager();
const room = () => charging.calculateMaxEventChargeCountWithinLimit('job');

// Charge only for rows actually written, and never write past the user's spending limit.
const sink = {
    async pushJobs(items) {
        const allowed = Math.min(items.length, room());
        if (allowed > 0) await Actor.pushData(items.slice(0, allowed), 'job');
        return { accepted: allowed, limitReached: allowed < items.length || room() <= 0 };
    },
};

// Local-only test hook: serve saved API responses instead of calling the live APIs. Ignored on the Apify platform.
const fixtureDir = !Actor.isAtHome() && process.env.JOBS_FIXTURE_DIR;
const lastCall = new Map();
const MIN_GAP_MS = 300; // per host, so no board API sees more than ~3 requests a second from a run

async function fetchJson(url) {
    const u = new URL(url);
    if (fixtureDir) {
        const name = `${u.hostname}${u.pathname}`.replace(/[^A-Za-z0-9.-]+/g, '_');
        try { return { status: 200, body: JSON.parse(await readFile(`${fixtureDir}/${name}.json`, 'utf8')) }; } catch { return { status: 404, body: null }; }
    }
    for (let attempt = 0; ; attempt++) {
        const wait = (lastCall.get(u.hostname) ?? 0) + MIN_GAP_MS - Date.now();
        if (wait > 0) await sleep(wait);
        lastCall.set(u.hostname, Date.now());
        let res;
        try {
            res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'company-job-boards-actor/0.1 (+https://apify.com)' }, signal: AbortSignal.timeout(60000) });
        } catch (err) {
            if (attempt >= 2) throw err;
            await sleep(1000 * 2 ** attempt);
            continue;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
            const retryAfter = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
            await sleep(Number.isFinite(retryAfter) ? Math.min(retryAfter, 30) * 1000 : 2000 * 2 ** attempt);
            continue;
        }
        let body = null;
        if (res.status === 200) { try { body = await res.json(); } catch { body = null; } } else await res.arrayBuffer().catch(() => {});
        return { status: res.status, body };
    }
}

const report = await runScrape({ config, fetchJson, sink, log });
await Actor.setValue('RUN_REPORT', report);

const total = report.reduce((n, r) => n + r.jobs, 0);
const failed = report.filter((r) => r.status === 'error').length;
if (total === 0 && failed === report.length) await Actor.fail('Every company failed to load. See RUN_REPORT.');
await Actor.exit(`Returned ${total} jobs from ${report.length} companies.`);
