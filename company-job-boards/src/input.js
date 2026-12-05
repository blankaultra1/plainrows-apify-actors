// Turns raw Actor input into a clean list of job boards to read. No network, no SDK.

export const SOURCES = ['greenhouse', 'lever', 'ashby'];
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/** One company reference -> { source|null, slug, region? }. source null = detect it. */
export function parseTarget(raw) {
    const value = String(raw?.url ?? raw ?? '').trim();
    if (!value) return null;

    const shorthand = value.match(/^(greenhouse|lever|lever-eu|ashby):(.+)$/i);
    if (shorthand) {
        const kind = shorthand[1].toLowerCase();
        const slug = shorthand[2].trim();
        if (!SLUG.test(slug)) return null;
        return kind === 'lever-eu' ? { source: 'lever', slug, region: 'eu' } : { source: kind, slug };
    }
    if (SLUG.test(value) && !value.includes('.')) return { source: null, slug: value };

    let url;
    try { url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { return null; }
    const host = url.hostname.toLowerCase();
    const first = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '');
    const pick = (source, slug, extra = {}) => (slug && SLUG.test(slug) ? { source, slug, ...extra } : null);

    if (/^(boards|job-boards|boards-api)(\.eu)?\.greenhouse\.io$/.test(host)) {
        if (first === 'embed') return pick('greenhouse', url.searchParams.get('for'));
        const parts = url.pathname.split('/').filter(Boolean);
        return pick('greenhouse', host.startsWith('boards-api') ? parts[2] : first);
    }
    if (host === 'jobs.lever.co') return pick('lever', first);
    if (host === 'jobs.eu.lever.co') return pick('lever', first, { region: 'eu' });
    if (host === 'jobs.ashbyhq.com') return pick('ashby', first);
    return null;
}

const list = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean);

export function normalizeInput(input = {}) {
    const errors = [];
    const targets = [];
    const seen = new Set();
    for (const raw of input.companies ?? []) {
        const t = parseTarget(raw);
        if (!t) { errors.push(`Not a Greenhouse, Lever or Ashby job board: ${JSON.stringify(raw?.url ?? raw)}`); continue; }
        const key = `${t.source ?? '*'}:${t.slug.toLowerCase()}:${t.region ?? ''}`;
        if (!seen.has(key)) { seen.add(key); targets.push(t); }
    }
    if (!targets.length) errors.push('Add at least one company in "companies".');

    let postedSince = null;
    if (input.postedSince) {
        const d = new Date(input.postedSince);
        if (Number.isNaN(d.getTime())) errors.push(`postedSince is not a date: ${input.postedSince}`);
        else postedSince = d.toISOString().slice(0, 10);
    }
    const max = Number.parseInt(input.maxJobsPerCompany, 10);
    return {
        errors,
        targets,
        titleKeywords: list(input.titleKeywords),
        locationKeywords: list(input.locationKeywords),
        remoteOnly: input.remoteOnly === true,
        postedSince,
        maxJobsPerCompany: Number.isFinite(max) && max > 0 ? Math.min(max, 100000) : 0,
        includeDescription: input.includeDescription !== false,
        includeGreenhousePay: input.includeGreenhousePay === true,
        redactContacts: input.redactContacts !== false,
    };
}
