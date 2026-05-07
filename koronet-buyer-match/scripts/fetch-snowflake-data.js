// Fetches buyer/procurement data from Snowflake and writes to public/data/buyers.json
// Run locally: SNOWFLAKE_ACCOUNT=... SNOWFLAKE_USER=... node scripts/fetch-snowflake-data.js
// Run in CI: GitHub Action provides env vars from secrets.

const snowflake = require('snowflake-sdk');
const fs = require('fs').promises;
const path = require('path');

const QUERY = `
WITH buyer_universe AS (
    SELECT company_id, company_name, industry, komet_account_type, komet_status
    FROM PRODUCTION.ANALYTICS.COMPANIES
    WHERE ks_flag = TRUE
      AND industry IN ('Floral - Wholesaler', 'Floral - Importer', 'Floral - Wholesalers', 'Floral - Retailer')
),
stats_2025 AS (
    SELECT pd.company_id, pd.product_category_name,
        AVG(pd.unit_cost) AS avg_price_global,
        AVG(CASE WHEN port_origin ILIKE ANY ('MI%', 'MIA%', 'FL%') THEN unit_cost END) AS avg_price_miami,
        AVG(CASE WHEN port_origin ILIKE ANY ('bgt%', 'bog%', 'bo%', 'chi%', 'co%', 'col%', 'ec%', 'gua%', 'lim%', 'li%', 'mde%', 'med%', 'mex%', 'per%', 'pty%', 'panama%', 'qui%', 'quito%', 'sjo%', 'san jose%', 'uio%') THEN unit_cost END) AS avg_price_latam,
        SUM(pd.total_cost) AS total_spent
    FROM PRODUCTION.ANALYTICS.PROCUREMENT_DETAILS pd
    INNER JOIN buyer_universe bu ON pd.company_id = bu.company_id
    WHERE pd.ks_flag = TRUE
      AND pd.shipping_date >= '2025-01-01'
      AND pd.shipping_date < '2026-01-01'
    GROUP BY pd.company_id, pd.product_category_name
),
stats_2026 AS (
    SELECT pd.company_id, pd.product_category_name,
        AVG(pd.unit_cost) AS avg_price_global,
        AVG(CASE WHEN port_origin ILIKE ANY ('MI%', 'MIA%', 'FL%') THEN unit_cost END) AS avg_price_miami,
        AVG(CASE WHEN port_origin ILIKE ANY ('bgt%', 'bog%', 'bo%', 'chi%', 'co%', 'col%', 'ec%', 'gua%', 'lim%', 'li%', 'mde%', 'med%', 'mex%', 'per%', 'pty%', 'panama%', 'qui%', 'quito%', 'sjo%', 'san jose%', 'uio%') THEN unit_cost END) AS avg_price_latam
    FROM PRODUCTION.ANALYTICS.PROCUREMENT_DETAILS pd
    INNER JOIN buyer_universe bu ON pd.company_id = bu.company_id
    WHERE pd.ks_flag = TRUE
      AND pd.shipping_date >= '2026-01-01'
      AND pd.shipping_date <= CURRENT_DATE
    GROUP BY pd.company_id, pd.product_category_name
),
buyer_totals AS (
    SELECT company_id, SUM(total_spent) AS buyer_total_2025
    FROM stats_2025
    GROUP BY company_id
),
combined AS (
    SELECT s25.company_id, s25.product_category_name,
        COALESCE(s26.avg_price_global, s25.avg_price_global) AS avg_price_global,
        COALESCE(s26.avg_price_miami, s25.avg_price_miami) AS avg_price_miami,
        COALESCE(s26.avg_price_latam, s25.avg_price_latam) AS avg_price_latam,
        CASE WHEN s26.company_id IS NOT NULL THEN '2026 YTD' ELSE '2025' END AS price_year,
        s25.total_spent AS total_spent_category
    FROM stats_2025 s25
    LEFT JOIN stats_2026 s26
        ON s25.company_id = s26.company_id
        AND s25.product_category_name = s26.product_category_name
),
ranked_products AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY total_spent_category DESC) AS product_rank
    FROM combined
)
SELECT
    bu.company_name,
    bu.industry,
    bu.komet_account_type AS account_type,
    bu.komet_status,
    ROUND(bt.buyer_total_2025, 2) AS buyer_total_2025,
    rp.product_category_name AS category,
    rp.product_rank AS rank,
    ROUND(rp.avg_price_global, 2) AS avg_price_global,
    ROUND(rp.avg_price_miami, 2) AS avg_price_miami,
    ROUND(rp.avg_price_latam, 2) AS avg_price_latam,
    rp.price_year,
    ROUND(rp.total_spent_category, 2) AS total_spent
FROM buyer_universe bu
LEFT JOIN buyer_totals bt ON bu.company_id = bt.company_id
LEFT JOIN ranked_products rp
    ON bu.company_id = rp.company_id
    AND rp.product_rank <= 50
ORDER BY bu.company_name ASC, rp.product_rank ASC NULLS LAST;
`;

async function main() {
  const required = ['SNOWFLAKE_ACCOUNT', 'SNOWFLAKE_USER', 'SNOWFLAKE_PASSWORD', 'SNOWFLAKE_WAREHOUSE'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error('Missing env vars:', missing.join(', '));
    process.exit(1);
  }

  console.log('Connecting to Snowflake...');
  const conn = snowflake.createConnection({
    account: process.env.SNOWFLAKE_ACCOUNT,
    username: process.env.SNOWFLAKE_USER,
    password: process.env.SNOWFLAKE_PASSWORD,
    warehouse: process.env.SNOWFLAKE_WAREHOUSE,
    database: process.env.SNOWFLAKE_DATABASE || 'PRODUCTION',
    schema: process.env.SNOWFLAKE_SCHEMA || 'ANALYTICS',
    role: process.env.SNOWFLAKE_ROLE || undefined,
  });

  await new Promise((resolve, reject) => {
    conn.connect((err) => (err ? reject(err) : resolve()));
  });
  console.log('Connected. Running master query...');

  const rows = await new Promise((resolve, reject) => {
    conn.execute({
      sqlText: QUERY,
      complete: (err, _stmt, rows) => (err ? reject(err) : resolve(rows)),
    });
  });

  console.log('Got ' + rows.length + ' rows from Snowflake');

  // Snowflake returns column names in UPPERCASE by default
  const cleanRows = rows.map((r) => ({
    company_name: r.COMPANY_NAME ?? r.company_name,
    industry: r.INDUSTRY ?? r.industry,
    account_type: r.ACCOUNT_TYPE ?? r.account_type,
    komet_status: r.KOMET_STATUS ?? r.komet_status,
    buyer_total_2025: numOrNull(r.BUYER_TOTAL_2025 ?? r.buyer_total_2025),
    category: r.CATEGORY ?? r.category,
    rank: numOrNull(r.RANK ?? r.rank),
    avg_price_global: numOrNull(r.AVG_PRICE_GLOBAL ?? r.avg_price_global),
    avg_price_miami: numOrNull(r.AVG_PRICE_MIAMI ?? r.avg_price_miami),
    avg_price_latam: numOrNull(r.AVG_PRICE_LATAM ?? r.avg_price_latam),
    price_year: r.PRICE_YEAR ?? r.price_year,
    total_spent: numOrNull(r.TOTAL_SPENT ?? r.total_spent),
  }));

  const outputDir = path.join('public', 'data');
  await fs.mkdir(outputDir, { recursive: true });

  const buyersPath = path.join(outputDir, 'buyers.json');
  await fs.writeFile(buyersPath, JSON.stringify(cleanRows));
  console.log('Wrote ' + buyersPath);

  const buyerCount = new Set(cleanRows.map((r) => r.company_name)).size;
  const meta = {
    last_updated: new Date().toISOString(),
    row_count: cleanRows.length,
    buyer_count: buyerCount,
  };
  await fs.writeFile(path.join(outputDir, 'metadata.json'), JSON.stringify(meta, null, 2));
  console.log('Wrote metadata: ' + buyerCount + ' buyers, ' + cleanRows.length + ' rows');

  await new Promise((resolve) => conn.destroy(resolve));
  console.log('Done.');
}

function numOrNull(v) {
  if (v == null) return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
