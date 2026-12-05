# Company Job Boards: Greenhouse, Lever, Ashby

Get every open job from companies that hire through Greenhouse, Lever or Ashby, in one run and one schema. Paste a mixed list of careers pages and get one row per job: title, department, location, remote or not, pay where the company publishes it, the description, and the apply link.

It reads each platform's public job-board API, the same data the company's own careers page shows. No login, no browser, no proxies.

Useful for tracking who is hiring for what (sales and market research), feeding a niche job board, and watching target companies for new roles.

## Input

- **Companies**: any mix of
  - careers-page URLs: `https://boards.greenhouse.io/acme`, `https://jobs.lever.co/acme`, `https://jobs.ashbyhq.com/acme`
  - platform and board name: `greenhouse:acme`, `lever:acme`, `lever-eu:acme`, `ashby:acme`
  - just the board name: `acme`. The Actor tries Greenhouse, then Lever, then Ashby and uses the first one with open jobs.
- **Title contains any of** / **Location contains any of**: keep only matching jobs.
- **Remote jobs only**
- **Posted since**: a date. Use it on scheduled runs to pick up only new jobs.
- **Max jobs per company**: caps what you pay per company.
- **Include job description**: on by default.
- **Look up Greenhouse pay ranges**: off by default (one extra request per Greenhouse job).
- **Remove emails and phone numbers from descriptions**: on by default.

```json
{
    "companies": ["https://jobs.ashbyhq.com/ramp", "greenhouse:stripe", "lever:leverdemo"],
    "titleKeywords": ["engineer", "developer"],
    "postedSince": "2026-11-01"
}
```

Filters are applied before anything is saved, so you only pay for jobs that match.

## Output

One row per job:

| Field | Notes |
|---|---|
| `source` | `greenhouse`, `lever` or `ashby` |
| `company`, `companyName` | Board name; display name where the platform gives one (Greenhouse) |
| `jobId`, `title` | |
| `department`, `team` | |
| `location`, `allLocations`, `country` | Primary location, every listed location, country where given |
| `workplaceType` | `remote`, `hybrid`, `onsite`, or `null` when the company doesn't say |
| `employmentType` | As the company states it |
| `salaryMin`, `salaryMax`, `salaryCurrency`, `salaryInterval`, `salarySummary` | Only when the company publishes pay |
| `postedAt`, `updatedAt` | ISO 8601. Lever gives a posted date only; Ashby a published date only |
| `jobUrl`, `applyUrl` | |
| `description` | Plain text |
| `language`, `requisitionId` | Greenhouse only |
| `scrapedAt` | |

Fields a platform doesn't provide come back as `null`.

Every run also saves a `RUN_REPORT` record in the key-value store: per company, which platform was used, how many jobs were on the board, how many matched, how many were returned, and a status (`ok`, `empty`, `not-found`, `error`, `budget-reached`).

## Pricing

Pay per event. You pay for jobs you receive, not for run time.

| Event | Price |
|---|---|
| Job | $0.0015 ($1.50 per 1,000) |
| Actor start | $0.00005 |

Companies that can't be found or have no matching jobs cost nothing. The run stops cleanly at your spending limit.

## Good to know

- Only jobs a company has published publicly are returned.
- Greenhouse's list of jobs doesn't include pay; turn on the pay lookup if you need it.
- A bare board name can exist on more than one platform for different companies. Use a URL or the `platform:name` form when it matters.
- Job descriptions belong to the companies that wrote them. Emails and phone numbers in them are masked by default; names written into a description are not removed.
- Requests are paced to a few per second per platform.

This is an independent tool. It is not affiliated with, endorsed by or sponsored by Greenhouse, Lever or Ashby; their names are used only to say which job boards it reads.
