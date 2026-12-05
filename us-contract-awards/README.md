# US Federal Contract Awards (USAspending)

Search US federal awards and get one clean row per award: who won it, how much it's worth, which agency awarded it, when it starts and ends, and a link to the full record.

Data comes from the official USAspending.gov API, the U.S. Treasury's public record of federal spending. No API key, no login, no browser.

Useful for government contractors watching what competitors win, finding contracts that are about to expire and come up for re-bid, sizing a market by NAICS code or agency, and building lead lists of companies that just won federal money.

## Input

- **Award type**: contracts, IDVs (contract vehicles), or grants. One group per run.
- **Keywords**: words or phrases, at least 3 characters each.
- **Recipients**: company or organization names, or UEI numbers.
- **Awarding agencies**: full names, for example `Department of Veterans Affairs`.
- **NAICS codes**: 2 to 6 digits (contracts and IDVs).
- **Place of performance (states)**: two-letter codes.
- **From date / To date**: the period to search. An award is included when it had activity (a new award or a modification) in that period, so long-running awards that started earlier can appear. Defaults to the last 30 days, or 90 days for grants, which reach USAspending later.
- **Minimum / Maximum award amount** in USD.
- **Order**: largest amount first, or latest start date first.
- **Max awards**: caps what you pay. Default 500.

All filters are optional and combine with AND.

```json
{
    "awardGroup": "contracts",
    "keywords": ["cybersecurity"],
    "agencies": ["Department of Homeland Security"],
    "dateFrom": "2026-10-01",
    "minAmount": 1000000,
    "maxAwards": 200
}
```

## Output

| Field | Notes |
|---|---|
| `awardId` | The government's award number |
| `awardGroup`, `awardType` | `contracts`, `idvs` or `grants`, plus the specific type |
| `recipientName`, `recipientUei` | Who received the award |
| `awardAmount`, `totalOutlays` | USD |
| `description` | The award description as filed |
| `awardingAgency`, `awardingSubAgency`, `fundingAgency`, `fundingSubAgency` | |
| `startDate`, `endDate`, `lastModifiedDate` | `YYYY-MM-DD` |
| `naicsCode`, `naicsDescription`, `pscCode`, `pscDescription` | Contracts and IDVs |
| `placeOfPerformanceState` | Two-letter code |
| `awardUrl` | The award's page on usaspending.gov |
| `source`, `scrapedAt` | |

Fields the source doesn't provide for an award come back as `null`.

Every run also saves a `RUN_REPORT` record in the key-value store with the search used, pages read, awards returned and a status (`ok`, `no-results`, `partial`, `budget-reached`, `error`).

## Pricing

Pay per event. You pay for awards you receive, not for run time.

| Event | Price |
|---|---|
| Award | $0.0015 ($1.50 per 1,000) |
| Actor start | $0.00005 |

A search with no results, or one that fails, costs nothing beyond the start event. The run stops cleanly at your spending limit.

## Good to know

- One search returns at most about 10,000 awards. For more, split the date range or add filters and run again.
- These are prime awards. Sub-awards are not included.
- Recipients are organizations as recorded by the government. Data is published by the U.S. government and is in the public domain; USAspending's own data caveats apply (agencies report with some delay, and Department of Defense contract data is published about 90 days late).
- Requests are paced to a few per second.

This is an independent tool. It is not affiliated with, endorsed by or sponsored by USAspending.gov, the U.S. Department of the Treasury or any government agency.
