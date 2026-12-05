# Plainrows Data: Apify actors

Small, focused data actors for the [Apify](https://apify.com) platform. Each one reads an official public API (no login, no browser, no proxies) and returns one clean row per record, with a run report saved alongside the data.

| Actor | What it returns | Source |
|---|---|---|
| [company-job-boards](company-job-boards) | Every open job from companies hiring on Greenhouse, Lever or Ashby, in one schema: title, department, location, remote or not, pay where published, description and apply link. | Greenhouse, Lever and Ashby public job-board APIs |
| [us-contract-awards](us-contract-awards) | US federal contracts, IDVs and grants: who won, how much, which agency, when it starts and ends. Filter by keyword, recipient, agency, NAICS, state, amount and date. | USAspending.gov API |

## How they're built

- Node.js 20+ with the Apify SDK v3 (`apify` package), ES modules
- Input validated against `.actor/input_schema.json`; output fields described in `.actor/dataset_schema.json`
- Pay-per-event pricing (`pricing/events.json`): you pay for rows returned, not run time, and runs stop cleanly at the spending limit
- Requests paced to a few per second per source
- Every run writes a `RUN_REPORT` record to the key-value store with what was searched, what came back and a status

## Run one locally

```bash
cd company-job-boards
npm install
npm start
```

Or with the [Apify CLI](https://docs.apify.com/cli): `apify run`. Each actor's folder has its own README with input and output fields.

## Notes

These are independent tools, not affiliated with Greenhouse, Lever, Ashby, USAspending.gov or any government agency. Data comes from public sources; see each actor's README for caveats.
