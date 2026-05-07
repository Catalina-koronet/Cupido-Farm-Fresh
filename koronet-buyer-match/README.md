# Koronet Buyer Match

Daily buyer-vendor matching tool for the Koronet sales team.
Pulls top 50 procurement categories per buyer from Snowflake, displays vendor (finca) matches with negotiation guidance, and refreshes automatically every morning.

## Stack
- **Next.js 14** (App Router) on **Vercel**
- **Tailwind CSS** for styling
- **Snowflake** as data source
- **GitHub Actions** for daily cron refresh
- Static JSON in `public/data/` (no live database connection at runtime)

## Quick Start

### 1. Local development

```bash
npm install
cp .env.example .env.local
# fill in your Snowflake credentials in .env.local
npm run fetch-data    # pulls latest from Snowflake → public/data/buyers.json
npm run dev           # http://localhost:3000
```

### 2. Deploy to Vercel

1. Push this repo to GitHub
2. Go to [vercel.com/new](https://vercel.com/new), import the repo, click Deploy
3. (Optional) Settings → Deployment Protection → enable Vercel Authentication so only your team can access

### 3. Configure GitHub secrets

In your GitHub repo → Settings → Secrets and variables → Actions, add:

| Secret | Value |
|---|---|
| `SNOWFLAKE_ACCOUNT` | e.g. `mozartdata-mozartjiol` |
| `SNOWFLAKE_USER` | your username |
| `SNOWFLAKE_PASSWORD` | your password |
| `SNOWFLAKE_WAREHOUSE` | warehouse name |
| `SNOWFLAKE_ROLE` | (optional) |

### 4. Trigger first refresh

GitHub → Actions tab → "Refresh Snowflake data" → "Run workflow". After it completes (~2 min), Vercel will auto-redeploy with fresh data.

The cron is set to **6:00 AM EST daily**. Edit `.github/workflows/refresh-data.yml` to change.

## Data logic

The master query in `scripts/fetch-snowflake-data.js`:

- **Buyer universe**: all `Floral - Wholesaler`, `Floral - Importer`, `Floral - Retailer` from `COMPANIES` where `ks_flag = TRUE`
- **Total spent per buyer**: sum of `total_cost` across full 2025 calendar year
- **Top 50 categories per buyer**: ranked by 2025 spend, using `ROW_NUMBER()`
- **Average prices**: 2026 YTD when available, fallback to 2025
- **Region split**: Miami = `port_origin ILIKE 'MI%','MIA%','FL%'` · LATAM = `port_origin ILIKE 'bgt%','bog%','ec%','uio%' ...`
- **Cost field**: `unit_cost` (procurement, not sales)

## File structure

```
.github/workflows/refresh-data.yml   ← daily cron
app/                                  ← Next.js app router pages
components/BuyerMatchTerminal.js      ← main React component
public/data/buyers.json               ← data file (auto-updated)
public/data/metadata.json             ← last refresh timestamp
scripts/fetch-snowflake-data.js       ← Snowflake → JSON pipeline
```

## Updating the SQL

To change which buyers or how prices are computed, edit the `QUERY` constant in `scripts/fetch-snowflake-data.js`. Test locally with `npm run fetch-data` before pushing.

## Adding fincas (vendors)

Currently the 10 fincas in `components/BuyerMatchTerminal.js` are mock data. To wire in real Snowflake VENDORS:

1. Add a second query to the fetch script that pulls vendor portfolio data
2. Write to `public/data/vendors.json`
3. Update the component to fetch and use that file instead of the hardcoded `FINCAS` array

## Troubleshooting

**"Could not load data" on the deployed site:**
- The first deploy uses the seed `buyers.json` (4 buyers). Run the GitHub Action to populate.

**GitHub Action fails:**
- Check the action logs. Most failures are missing/wrong Snowflake secrets.
- Confirm your Snowflake user has SELECT on `PRODUCTION.ANALYTICS.PROCUREMENT_DETAILS` and `PRODUCTION.ANALYTICS.COMPANIES`.

**Vercel doesn't redeploy after Action:**
- In Vercel settings, confirm "Auto-deploy on push" is enabled for `main` branch.
