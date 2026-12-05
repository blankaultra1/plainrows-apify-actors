// Turns raw Actor input into one clean USAspending award search. No network, no SDK.

export const GROUPS = {
    contracts: { codes: ['A', 'B', 'C', 'D'], typeField: 'Contract Award Type' },
    idvs: { codes: ['IDV_A', 'IDV_B', 'IDV_B_A', 'IDV_B_B', 'IDV_B_C', 'IDV_C', 'IDV_D', 'IDV_E'], typeField: 'Contract Award Type' },
    grants: { codes: ['02', '03', '04', '05'], typeField: 'Award Type' },
};
export const MAX_AWARDS = 10000; // the API stops paging at about 10,000 rows per search
const EARLIEST = '2007-10-01';
const US_STATE = /^[A-Z]{2}$/;

const strList = (v) => [...new Set((Array.isArray(v) ? v : []).map((s) => String(s?.url ?? s ?? '').trim()).filter(Boolean))];
const isoDay = (d) => d.toISOString().slice(0, 10);

function parseDate(value, label, errors) {
    if (value == null || value === '') return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) { errors.push(`${label} is not a date: ${value}`); return null; }
    return isoDay(d);
}
function parseAmount(value, label, errors) {
    if (value == null || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) { errors.push(`${label} is not a positive number: ${value}`); return null; }
    return n;
}

export function normalizeInput(input = {}, today = new Date()) {
    const errors = [];
    const awardGroup = Object.hasOwn(GROUPS, input.awardGroup) ? input.awardGroup : 'contracts';
    if (input.awardGroup && awardGroup !== input.awardGroup) errors.push(`Unknown awardGroup "${input.awardGroup}", using contracts.`);

    let dateTo = parseDate(input.dateTo, 'dateTo', errors) ?? isoDay(today);
    // Grants reach USAspending weeks after they are made, so their default window is wider.
    const defaultDays = awardGroup === 'grants' ? 90 : 30;
    let dateFrom = parseDate(input.dateFrom, 'dateFrom', errors) ?? isoDay(new Date(new Date(dateTo).getTime() - defaultDays * 86400000));
    if (dateFrom < EARLIEST) { errors.push(`dateFrom moved to ${EARLIEST}, the earliest date this search covers.`); dateFrom = EARLIEST; }
    if (dateTo < dateFrom) { errors.push('dateTo is before dateFrom; swapped.'); [dateFrom, dateTo] = [dateTo, dateFrom]; }

    let minAmount = parseAmount(input.minAmount, 'minAmount', errors);
    let maxAmount = parseAmount(input.maxAmount, 'maxAmount', errors);
    if (minAmount != null && maxAmount != null && maxAmount < minAmount) [minAmount, maxAmount] = [maxAmount, minAmount];

    const states = strList(input.states).map((s) => s.toUpperCase());
    for (const s of states) if (!US_STATE.test(s)) errors.push(`State must be a two-letter code: ${s}`);

    const naicsCodes = strList(input.naicsCodes);
    for (const c of naicsCodes) if (!/^\d{2,6}$/.test(c)) errors.push(`NAICS code must be 2 to 6 digits: ${c}`);

    const max = Number.parseInt(input.maxAwards, 10);
    return {
        errors,
        awardGroup,
        keywords: strList(input.keywords).filter((k) => k.length >= 3),
        shortKeywords: strList(input.keywords).filter((k) => k.length < 3),
        recipients: strList(input.recipients),
        agencies: strList(input.agencies),
        naicsCodes: naicsCodes.filter((c) => /^\d{2,6}$/.test(c)),
        states: states.filter((s) => US_STATE.test(s)),
        dateFrom,
        dateTo,
        minAmount,
        maxAmount,
        sortBy: input.sortBy === 'startDate' ? 'startDate' : 'amount',
        maxAwards: Number.isFinite(max) && max > 0 ? Math.min(max, MAX_AWARDS) : 500,
    };
}
