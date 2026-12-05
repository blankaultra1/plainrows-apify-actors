// USAspending.gov Advanced Award Search: POST https://api.usaspending.gov/api/v2/search/spending_by_award/
// Official U.S. Treasury API, no key. Builds the request body and maps a result row to our output shape.
import { GROUPS } from './input.js';

export const SEARCH_URL = 'https://api.usaspending.gov/api/v2/search/spending_by_award/';
export const PAGE_SIZE = 100;

const CORE = ['Award ID', 'Recipient Name', 'Start Date', 'End Date', 'Award Amount', 'Description', 'Awarding Agency', 'Awarding Sub Agency', 'Funding Agency', 'Funding Sub Agency'];
const EXTRA = ['Recipient UEI', 'Total Outlays', 'Last Modified Date', 'Place of Performance State Code', 'NAICS', 'PSC'];

/** Which columns to ask for. The wide set is tried first; if the API rejects it, the caller retries with wide=false. */
export function fieldsFor(group, wide) {
    const typeField = GROUPS[group].typeField;
    const extra = group === 'grants' ? EXTRA.filter((f) => f !== 'NAICS' && f !== 'PSC') : EXTRA;
    return wide ? [...CORE, typeField, ...extra] : CORE;
}

export function buildBody(config, page, wide) {
    const filters = {
        award_type_codes: GROUPS[config.awardGroup].codes,
        time_period: [{ start_date: config.dateFrom, end_date: config.dateTo }],
    };
    if (config.keywords.length) filters.keywords = config.keywords;
    if (config.recipients.length) filters.recipient_search_text = config.recipients;
    if (config.agencies.length) filters.agencies = config.agencies.map((name) => ({ type: 'awarding', tier: 'toptier', name }));
    if (config.naicsCodes.length) filters.naics_codes = config.naicsCodes;
    if (config.states.length) filters.place_of_performance_locations = config.states.map((state) => ({ country: 'USA', state }));
    if (config.minAmount != null || config.maxAmount != null) {
        const range = {};
        if (config.minAmount != null) range.lower_bound = config.minAmount;
        if (config.maxAmount != null) range.upper_bound = config.maxAmount;
        filters.award_amounts = [range];
    }
    return {
        subawards: false,
        filters,
        fields: fieldsFor(config.awardGroup, wide),
        sort: config.sortBy === 'startDate' ? 'Start Date' : 'Award Amount',
        order: 'desc',
        page,
        limit: PAGE_SIZE,
    };
}

const text = (v) => (v == null ? null : String(v).replace(/\s+/g, ' ').trim() || null);
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
/** NAICS / PSC come back as a plain code or as { code, description }. */
const coded = (v) => (v && typeof v === 'object' ? { code: text(v.code), description: text(v.description) } : { code: text(v), description: null });

export function toAward(row, group, scrapedAt) {
    const naics = coded(row.NAICS);
    const psc = coded(row.PSC);
    const internalId = text(row.generated_internal_id);
    return {
        source: 'usaspending',
        awardGroup: group,
        awardId: text(row['Award ID']),
        awardType: text(row[GROUPS[group].typeField]),
        recipientName: text(row['Recipient Name']),
        recipientUei: text(row['Recipient UEI']),
        awardAmount: num(row['Award Amount']),
        totalOutlays: num(row['Total Outlays']),
        description: text(row.Description),
        awardingAgency: text(row['Awarding Agency']),
        awardingSubAgency: text(row['Awarding Sub Agency']),
        fundingAgency: text(row['Funding Agency']),
        fundingSubAgency: text(row['Funding Sub Agency']),
        startDate: day(row['Start Date']),
        endDate: day(row['End Date']),
        lastModifiedDate: day(row['Last Modified Date']),
        naicsCode: naics.code,
        naicsDescription: naics.description,
        pscCode: psc.code,
        pscDescription: psc.description,
        placeOfPerformanceState: text(row['Place of Performance State Code']),
        awardUrl: internalId ? `https://www.usaspending.gov/award/${encodeURIComponent(internalId)}` : null,
        scrapedAt,
    };
}
