import { useState, useMemo, useEffect } from 'react';
import Papa from 'papaparse';
import {
  Search, ArrowLeft, RefreshCw, X, ChevronRight, ChevronDown,
  TrendingUp, TrendingDown, Building2, Flower2, MapPin,
  Sparkles, Target, AlertCircle, CheckCircle2, Download,
  ArrowRight, Handshake, Zap, Calendar
} from 'lucide-react';

// === DATA SOURCE CONFIG ===
// In production (hosted on Vercel/GitHub), set DATA_URL to your JSON endpoint.
// The artifact will try the URL first; if it fails, falls back to local CSV.
// Example: 'https://raw.githubusercontent.com/koronet/buyer-match/main/data/buyers.json'
const DATA_URL = ""; // ← LEAVE EMPTY for local CSV mode; SET for hosted mode
const CSV_FILE = "top_50__products_purchased_by_company____modified_20260507T09_27_07.30863788905_00.csv";
const DATA_AS_OF = "May 7, 2026";

// --- 10 mock fincas (will be replaced with real Snowflake VENDORS data) ---
const FINCAS = [
  { name: "Finca Tibet", country: "Ecuador", port: "UIO", specialty: "Rosa premium",
    products: { "Rose": 0.42, "Spray Rose": 0.95, "Garden Rose": 1.85, "Rose Bouquets": 4.20 } },
  { name: "Hacienda Las Rosas", country: "Colombia", port: "BOG", specialty: "Rosa volumen",
    products: { "Rose": 0.55, "Carnation": 0.28, "Spray Rose": 1.10, "Stocks": 5.40 } },
  { name: "Flores del Valle", country: "Ecuador", port: "UIO", specialty: "Mixto",
    products: { "Carnation": 0.27, "Rose": 0.48, "Spray Mums (pompons)": 2.10, "Hydrangea": 1.25, "Tulip": 3.45 } },
  { name: "Plantación Andina", country: "Colombia", port: "BOG", specialty: "Hortensias",
    products: { "Hydrangea": 1.15, "Spray Mums (pompons)": 2.05, "Carnation": 0.30, "Greens": 5.10 } },
  { name: "Finca El Edén", country: "Ecuador", port: "UIO", specialty: "Bulbos",
    products: { "Tulip": 3.40, "Asiatic Lilies": 0.85, "Ranunculus": 8.50, "Delphinium-Larkspur": 7.95 } },
  { name: "Cultivos Bellavista", country: "Colombia", port: "BOG", specialty: "Verdes",
    products: { "Greens": 4.80, "Eucalyptus": 5.20, "Leather Leaf": 2.10 } },
  { name: "Finca La Esperanza", country: "Ecuador", port: "UIO", specialty: "Rosa estándar",
    products: { "Rose": 0.45, "Carnation": 0.27, "Stocks": 5.30, "Snapdragons": 7.40 } },
  { name: "Flores Premier", country: "Colombia", port: "BOG", specialty: "Bouquets",
    products: { "Rose Bouquets": 4.95, "Bouquets & CB": 4.50, "Miscellaneous Flowers": 4.80, "Rose": 0.62 } },
  { name: "Hacienda San Miguel", country: "Ecuador", port: "UIO", specialty: "Variedad",
    products: { "Rose": 0.52, "Hydrangea": 1.40, "Delphinium-Larkspur": 7.50, "Snapdragons": 7.20, "Gerberas": 0.75 } },
  { name: "Cultivos del Sur", country: "Peru", port: "LIM", specialty: "Andina",
    products: { "Delphinium-Larkspur": 7.95, "Snapdragons": 7.50, "Ranunculus": 8.85, "Spray Mums (pompons)": 2.25, "Asiatic Lilies": 0.95 } },
];

const SNOWFLAKE_KENNICOTT = [
  { category: "Rose", rank: 1, avgPriceGlobal: 0.77, avgPriceMiami: 0.76, avgPriceLatam: 2.31, totalSpent: 10680621.15 },
  { category: "Miscellaneous Flowers", rank: 2, avgPriceGlobal: 4.60, avgPriceMiami: 5.72, avgPriceLatam: 6.50, totalSpent: 5019085.00 },
  { category: "Bouquets & CB", rank: 3, avgPriceGlobal: 5.20, avgPriceMiami: 4.86, avgPriceLatam: 5.56, totalSpent: 2923357.73 },
  { category: "Rose Bouquets", rank: 4, avgPriceGlobal: 5.76, avgPriceMiami: 5.73, avgPriceLatam: 5.63, totalSpent: 2901662.94 },
  { category: "Greens", rank: 5, avgPriceGlobal: 5.26, avgPriceMiami: 4.16, avgPriceLatam: 13.63, totalSpent: 2244176.92 },
];

const fmt2 = (n) => (n == null || isNaN(n) ? '—' : Number(n).toFixed(2));
const fmtMoney = (n) => (n == null || isNaN(n) ? '—' : '$' + Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 }));
const fmtMoneyShort = (n) => {
  if (n == null) return '—';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + n.toFixed(0);
};

const parseMoney = (v) => {
  if (v == null) return null;
  if (typeof v === 'number') return isNaN(v) ? null : v;
  const s = String(v).replace(/[$,\s]/g, '').trim();
  if (s === '' || s === '—' || s.toLowerCase() === 'null') return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
};

const downloadCSV = (rows, filename) => {
  const csv = rows.map(r => r.map(c => {
    const s = String(c ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// --- Reusable visual components ---

const StatCard = ({ label, value, accent = 'dark', icon: Icon, subtitle }) => {
  const bg = {
    darkest: 'bg-blue-950',
    dark: 'bg-blue-800',
    medium: 'bg-blue-600',
    light: 'bg-blue-500',
  }[accent];
  return (
    <div className={`${bg} rounded-2xl p-5 text-white shadow-sm`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-100/80">{label}</span>
        {Icon && <Icon size={16} className="text-blue-100/60" />}
      </div>
      <div className="text-3xl font-bold">{value}</div>
      {subtitle && <div className="text-xs text-blue-100/70 mt-1">{subtitle}</div>}
    </div>
  );
};

const Pill = ({ children, color = 'slate', size = 'sm' }) => {
  const styles = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-blue-100 text-blue-800',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-rose-100 text-rose-800',
    sky: 'bg-sky-100 text-sky-800',
    violet: 'bg-violet-100 text-violet-800',
    emerald: 'bg-emerald-100 text-emerald-800',
  }[color];
  const sizing = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  return <span className={`inline-flex items-center gap-1 ${sizing} rounded-md font-medium ${styles}`}>{children}</span>;
};

const matchStatus = (fincaPrice, buyerPrice) => {
  if (fincaPrice == null || buyerPrice == null) return null;
  const diff = fincaPrice - buyerPrice;
  const pct = buyerPrice > 0 ? (diff / buyerPrice) * 100 : 0;
  if (pct <= 0) return { tag: 'win', label: 'CLOSE THE DEAL', color: 'blue', diff, pct };
  if (pct <= 15) return { tag: 'negotiate', label: 'NEGOTIATE', color: 'amber', diff, pct };
  return { tag: 'expensive', label: 'TOO HIGH', color: 'rose', diff, pct };
};

const MatchBadge = ({ snow, csv, tolerance = 0.01 }) => {
  if (snow == null && csv == null) return <span className="text-slate-400 text-xs">—</span>;
  if (snow == null || csv == null) return <Pill color="amber">PARTIAL</Pill>;
  const diff = Math.abs(snow - csv);
  const rel = Math.max(Math.abs(snow), Math.abs(csv)) > 0 ? diff / Math.max(Math.abs(snow), Math.abs(csv)) : 0;
  if (diff < tolerance || rel < 0.005) return <Pill color="blue">✓ MATCH</Pill>;
  if (rel < 0.05) return <Pill color="amber">~ CLOSE</Pill>;
  return <Pill color="rose">✗ DIFF</Pill>;
};

export default function MatchTerminal() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [allRows, setAllRows] = useState([]);
  const [view, setView] = useState('match');
  const [selectedBuyer, setSelectedBuyer] = useState(null);
  const [expandedProduct, setExpandedProduct] = useState(null);
  const [searchBuyer, setSearchBuyer] = useState('');
  const [dataSource, setDataSource] = useState('csv'); // 'csv' or 'hosted'

  useEffect(() => {
    (async () => {
      try {
        let rows = [];
        if (DATA_URL) {
          try {
            const res = await fetch(DATA_URL, { cache: 'no-store' });
            if (res.ok) {
              const json = await res.json();
              rows = json.map((r) => ({
                buyer: (r.company_name || r['Company Name'] || '').trim(),
                industry: (r.industry || r['Industry'] || '').trim(),
                accountType: (r.account_type || r['Account Type'] || '').trim(),
                status: (r.komet_status || r['Komet Status'] || '').trim(),
                buyerTotal2025: parseMoney(r.buyer_total_2025 ?? r['Buyer Total 2025']),
                category: (r.category || r['CATEGORY'] || '').trim(),
                rank: parseInt(r.rank ?? r['RANK'], 10) || null,
                avgPriceGlobal: parseMoney(r.avg_price_global ?? r['Avg Price Global']),
                avgPriceMiami: parseMoney(r.avg_price_miami ?? r['Avg Price Miami']),
                avgPriceLatam: parseMoney(r.avg_price_latam ?? r['Avg Price LATAM']),
                priceYear: (r.price_year || r['Price Year'] || '').trim() || null,
                totalSpent: parseMoney(r.total_spent ?? r['Total Spent']),
              })).filter((r) => r.buyer);
              setAllRows(rows);
              setDataSource('hosted');
              setLoading(false);
              return;
            }
          } catch (urlErr) {
            console.warn('Hosted data unavailable, falling back to CSV:', urlErr);
          }
        }
        const text = await window.fs.readFile(CSV_FILE, { encoding: 'utf8' });
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
        rows = parsed.data
          .map((r) => ({
            buyer: (r['Company Name'] || '').trim(),
            industry: (r['Industry'] || '').trim(),
            accountType: (r['Account Type'] || '').trim(),
            status: (r['Komet Status'] || '').trim(),
            buyerTotal2025: parseMoney(r['Buyer Total 2025']),
            category: (r['CATEGORY'] || '').trim(),
            rank: parseInt(r['RANK'], 10) || null,
            avgPriceGlobal: parseMoney(r['Avg Price Global']),
            avgPriceMiami: parseMoney(r['Avg Price Miami']),
            avgPriceLatam: parseMoney(r['Avg Price LATAM']),
            priceYear: (r['Price Year'] || '').trim() || null,
            totalSpent: parseMoney(r['Total Spent']),
          }))
          .filter((r) => r.buyer && r.category);
        setAllRows(rows);
        setLoading(false);
      } catch (e) {
        setError(e.message || String(e));
        setLoading(false);
      }
    })();
  }, []);

  const buyersList = useMemo(() => {
    const map = new Map();
    allRows.forEach((r) => {
      if (!map.has(r.buyer)) {
        map.set(r.buyer, {
          name: r.buyer,
          industry: r.industry,
          accountType: r.accountType,
          status: r.status,
          buyerTotal2025: r.buyerTotal2025,
          items: [],
          totalSpent: 0,
        });
      }
      const b = map.get(r.buyer);
      b.items.push(r);
      b.totalSpent += r.totalSpent || 0;
      if (r.buyerTotal2025 != null && b.buyerTotal2025 == null) {
        b.buyerTotal2025 = r.buyerTotal2025;
      }
    });
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        displayTotal: b.buyerTotal2025 != null ? b.buyerTotal2025 : b.totalSpent,
        categoryCount: b.items.filter((it) => it.category).length,
        items: b.items.filter((it) => it.category).sort((a, b) => (a.rank || 999) - (b.rank || 999)),
      }))
      .sort((a, b) => (b.displayTotal || 0) - (a.displayTotal || 0));
  }, [allRows]);

  const filteredBuyers = useMemo(() => {
    if (!searchBuyer.trim()) return buyersList;
    const s = searchBuyer.toLowerCase();
    return buyersList.filter((b) => b.name.toLowerCase().includes(s));
  }, [buyersList, searchBuyer]);

  const buyerData = useMemo(() => {
    if (!selectedBuyer) return null;
    return buyersList.find((b) => b.name === selectedBuyer);
  }, [selectedBuyer, buyersList]);

  const productsWithMatches = useMemo(() => {
    if (!buyerData) return [];
    return buyerData.items.map((item) => {
      const referencePrice = item.avgPriceLatam ?? item.avgPriceGlobal;
      const offering = FINCAS
        .filter((f) => f.products[item.category] != null)
        .map((f) => {
          const fincaPrice = f.products[item.category];
          const status = matchStatus(fincaPrice, referencePrice);
          return { ...f, fincaPrice, status };
        })
        .sort((a, b) => a.fincaPrice - b.fincaPrice);
      const winners = offering.filter((o) => o.status?.tag === 'win').length;
      const negotiate = offering.filter((o) => o.status?.tag === 'negotiate').length;
      return { ...item, referencePrice, offering, winners, negotiate, fincaCount: offering.length };
    });
  }, [buyerData]);

  const expansionCandidates = useMemo(() => {
    if (!buyerData) return [];
    const buyerCats = new Set(buyerData.items.map((i) => i.category));
    const map = new Map();
    FINCAS.forEach((f) => {
      Object.entries(f.products).forEach(([cat, price]) => {
        if (!buyerCats.has(cat)) {
          if (!map.has(cat)) map.set(cat, []);
          map.get(cat).push({ ...f, price });
        }
      });
    });
    return Array.from(map.entries())
      .map(([category, fincas]) => ({
        category,
        fincas: fincas.sort((a, b) => a.price - b.price),
        minPrice: Math.min(...fincas.map((f) => f.price)),
        maxPrice: Math.max(...fincas.map((f) => f.price)),
      }))
      .sort((a, b) => a.minPrice - b.minPrice);
  }, [buyerData]);

  const verification = useMemo(() => {
    const csvKenn = allRows.filter((r) => r.buyer === 'Kennicott Brothers Company').sort((a, b) => (a.rank || 999) - (b.rank || 999));
    const byCat = new Map(csvKenn.map((r) => [r.category, r]));
    const merged = SNOWFLAKE_KENNICOTT.map((s) => ({ category: s.category, snowflake: s, csv: byCat.get(s.category) || null }));
    return { merged, csvCount: csvKenn.length };
  }, [allRows]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="animate-spin mx-auto text-blue-600 mb-3" size={28} />
          <div className="text-sm text-slate-600">Loading buyer data…</div>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center text-rose-600">
          <AlertCircle className="mx-auto mb-3" size={28} />
          <div className="text-sm">{error}</div>
        </div>
      </div>
    );
  }

  const totals = {
    buyers: buyersList.length,
    vendors: FINCAS.length,
    spend: buyersList.reduce((s, b) => s + (b.displayTotal || 0), 0),
    rows: allRows.length,
  };

  return (
    <div className="min-h-screen bg-slate-50" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
        body, html { font-family: 'Inter', system-ui, sans-serif; }
        .scroll-smooth::-webkit-scrollbar { width: 8px; height: 8px; }
        .scroll-smooth::-webkit-scrollbar-track { background: transparent; }
        .scroll-smooth::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
      `}</style>

      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-blue-700 rounded-lg flex items-center justify-center">
                <Flower2 size={18} className="text-white" />
              </div>
              <span className="font-bold text-lg text-slate-900">Koronet</span>
            </div>
            <div className="h-6 w-px bg-slate-300" />
            <span className="text-slate-700 font-medium text-base">Buyer-Vendor Match</span>
          </div>
          <div className="flex items-center gap-3">
            <Pill color="blue" size="xs">
              <Calendar size={10} /> 2025 calendar year · prices 2026 YTD
            </Pill>
            <span className="text-xs text-slate-500">Last sync: {DATA_AS_OF}</span>
            <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
              <RefreshCw size={16} className="text-slate-600" />
            </button>
          </div>
        </div>

        <div className="max-w-[1400px] mx-auto px-6 pb-3">
          <div className="inline-flex bg-slate-100 rounded-lg p-1 gap-1">
            {[
              { id: 'match', label: 'Buyer Match', icon: Target },
              { id: 'vendors', label: 'Vendor Catalog', icon: Building2 },
              { id: 'expansion', label: 'Portfolio Expansion', icon: Sparkles },
              { id: 'verify', label: 'Snowflake Check', icon: CheckCircle2 },
            ].map((tab) => {
              const active = view === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setView(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    active ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Icon size={14} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Buyers" value={totals.buyers} accent="darkest" icon={Building2} subtitle="Wholesalers + Importers + Retailers" />
          <StatCard label="Vendor Fincas" value={totals.vendors} accent="dark" icon={Flower2} subtitle="Mock data — pending Snowflake" />
          <StatCard label="Tracked Spend 2025" value={fmtMoneyShort(totals.spend)} accent="medium" icon={TrendingUp} subtitle="Calendar year, all categories" />
          <StatCard label="Buyer-Product Pairs" value={totals.rows.toLocaleString()} accent="light" icon={Target} subtitle="Top 50 per buyer" />
        </div>

        {view === 'match' && (
          <>
            {!selectedBuyer ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
                <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Top Buyers</h2>
                    <p className="text-sm text-slate-500 mt-0.5">Pick a buyer to start the morning review · sorted by 2025 procurement spend</p>
                  </div>
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search buyer…"
                      value={searchBuyer}
                      onChange={(e) => setSearchBuyer(e.target.value)}
                      className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <div className="overflow-auto scroll-smooth" style={{ maxHeight: 600 }}>
                  <table className="w-full">
                    <thead className="bg-slate-50 sticky top-0 z-10">
                      <tr>
                        <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">#</th>
                        <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">Buyer</th>
                        <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">Type</th>
                        <th className="text-right text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">Categories</th>
                        <th className="text-right text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3">Total Spent 2025</th>
                        <th className="text-right text-xs font-semibold text-slate-500 uppercase tracking-wider px-5 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBuyers.slice(0, 200).map((b, i) => (
                        <tr
                          key={b.name}
                          onClick={() => { setSelectedBuyer(b.name); setExpandedProduct(null); }}
                          className="border-t border-slate-100 hover:bg-blue-50/50 cursor-pointer transition-colors"
                        >
                          <td className="px-5 py-3 text-sm text-slate-400 font-medium">{i + 1}</td>
                          <td className="px-5 py-3">
                            <div className="font-semibold text-slate-900 text-sm">{b.name}</div>
                            {b.status && <div className="text-xs text-slate-500 mt-0.5">{b.status}</div>}
                          </td>
                          <td className="px-5 py-3">
                            {b.industry ? (
                              <Pill color="slate" size="xs">{b.industry.replace('Floral - ', '')}</Pill>
                            ) : <span className="text-slate-300 text-xs">—</span>}
                          </td>
                          <td className="px-5 py-3 text-sm text-right text-slate-600">{b.categoryCount}</td>
                          <td className="px-5 py-3 text-sm text-right font-semibold text-blue-700">{fmtMoney(b.displayTotal)}</td>
                          <td className="px-5 py-3 text-right">
                            <ChevronRight size={16} className="text-slate-400 ml-auto" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredBuyers.length > 200 && (
                  <div className="px-5 py-3 text-xs text-slate-500 border-t border-slate-200">
                    Showing first 200 of {filteredBuyers.length.toLocaleString()} buyers · use search to narrow
                  </div>
                )}
              </div>
            ) : (
              <BuyerDetail
                buyer={buyerData}
                products={productsWithMatches}
                expansionCandidates={expansionCandidates}
                expandedProduct={expandedProduct}
                setExpandedProduct={setExpandedProduct}
                onBack={() => { setSelectedBuyer(null); setExpandedProduct(null); }}
              />
            )}
          </>
        )}

        {view === 'vendors' && <VendorCatalog />}

        {view === 'expansion' && (
          <ExpansionView
            buyersList={buyersList}
            selectedBuyer={selectedBuyer}
            setSelectedBuyer={setSelectedBuyer}
            buyerData={buyerData}
            expansionCandidates={expansionCandidates}
          />
        )}

        {view === 'verify' && <VerifyView verification={verification} />}
      </main>

      <footer className="max-w-[1400px] mx-auto px-6 py-4 text-xs text-slate-400 flex items-center justify-between">
        <span>Source: {dataSource === 'hosted' ? 'Live Snowflake (hosted JSON)' : 'CSV upload'} · {totals.rows.toLocaleString()} rows · {totals.buyers} buyers</span>
        <span>USD prices · Procurement (purchases, not sales)</span>
      </footer>
    </div>
  );
}

function BuyerDetail({ buyer, products, expansionCandidates, expandedProduct, setExpandedProduct, onBack }) {
  const totalNegotiate = products.reduce((s, p) => s + p.negotiate, 0);
  const totalWinners = products.reduce((s, p) => s + p.winners, 0);

  const exportMatches = () => {
    const rows = [['Rank', 'Category', 'Buyer Avg LATAM', 'Buyer Avg Miami', 'Price Year', 'Total Spent 2025', 'Finca', 'Country', 'Finca Price', 'Diff $', 'Diff %', 'Status']];
    products.forEach((p) => {
      if (p.offering.length === 0) {
        rows.push([p.rank, p.category, fmt2(p.avgPriceLatam), fmt2(p.avgPriceMiami), p.priceYear || '—', fmt2(p.totalSpent), '—', '—', '—', '—', '—', 'NO_VENDOR']);
      } else {
        p.offering.forEach((o) => {
          rows.push([p.rank, p.category, fmt2(p.avgPriceLatam), fmt2(p.avgPriceMiami), p.priceYear || '—', fmt2(p.totalSpent),
            o.name, o.country, fmt2(o.fincaPrice),
            o.status ? fmt2(o.status.diff) : '—',
            o.status ? o.status.pct.toFixed(1) + '%' : '—',
            o.status?.tag || '—']);
        });
      }
    });
    downloadCSV(rows, `${buyer.name.replace(/[^a-z0-9]/gi, '_')}_match.csv`);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4 transition-colors">
          <ArrowLeft size={14} /> Back to buyers
        </button>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{buyer.name}</h2>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {buyer.industry && <Pill color="blue">{buyer.industry.replace('Floral - ', '')}</Pill>}
              {buyer.accountType && <Pill color="slate">{buyer.accountType}</Pill>}
              {buyer.status && <Pill color="slate">{buyer.status}</Pill>}
            </div>
            <p className="text-sm text-slate-500 mt-2">{buyer.categoryCount} categories tracked · top 50 most-purchased</p>
          </div>
          <button onClick={exportMatches} className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors">
            <Download size={14} /> Export match
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-slate-50 rounded-xl p-4">
            <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Total Spent 2025</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{fmtMoney(buyer.displayTotal)}</div>
            <div className="text-xs text-slate-500 mt-0.5">Full year procurement</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-4">
            <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Categories</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{buyer.categoryCount}</div>
          </div>
          <div className="bg-blue-50 rounded-xl p-4">
            <div className="text-xs text-blue-700 uppercase tracking-wider font-semibold flex items-center gap-1">
              <Handshake size={12} /> Close-the-deal
            </div>
            <div className="text-xl font-bold text-blue-700 mt-1">{totalWinners}</div>
            <div className="text-xs text-blue-600 mt-0.5">finca offers ≤ buyer's price</div>
          </div>
          <div className="bg-amber-50 rounded-xl p-4">
            <div className="text-xs text-amber-700 uppercase tracking-wider font-semibold flex items-center gap-1">
              <Zap size={12} /> Negotiation upside
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">{totalNegotiate}</div>
            <div className="text-xs text-amber-600 mt-0.5">finca within 15% of buyer's price</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="p-5 border-b border-slate-200">
          <h3 className="font-bold text-slate-900">Top {buyer.items.length} products purchased</h3>
          <p className="text-xs text-slate-500 mt-0.5">Click any row to see which fincas offer it · prices use 2026 YTD when available, fallback to 2025</p>
        </div>
        <div className="divide-y divide-slate-100">
          {products.map((p) => (
            <ProductRow
              key={p.category}
              product={p}
              isExpanded={expandedProduct === p.category}
              onToggle={() => setExpandedProduct(expandedProduct === p.category ? null : p.category)}
            />
          ))}
        </div>
      </div>

      {expansionCandidates.length > 0 && (
        <div className="bg-gradient-to-br from-violet-50 to-blue-50 rounded-2xl border border-violet-200 shadow-sm p-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={18} className="text-violet-600" />
                <h3 className="font-bold text-slate-900">Portfolio expansion opportunities</h3>
              </div>
              <p className="text-sm text-slate-600">
                <span className="font-semibold text-violet-700">{expansionCandidates.length} categories</span> our fincas offer that <span className="font-semibold">{buyer.name}</span> isn't currently buying. Pitch these to widen their portfolio.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
            {expansionCandidates.slice(0, 6).map((c) => (
              <div key={c.category} className="bg-white rounded-xl p-4 border border-violet-100">
                <div className="flex items-start justify-between mb-2">
                  <span className="font-semibold text-slate-900 text-sm">{c.category}</span>
                  <Pill color="violet" size="xs">NEW</Pill>
                </div>
                <div className="text-xs text-slate-500 mb-2">{c.fincas.length} finca{c.fincas.length > 1 ? 's' : ''} offer this</div>
                <div className="text-xs text-slate-700">From <span className="font-bold text-blue-700">${fmt2(c.minPrice)}</span> at {c.fincas[0].name}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ProductRow({ product, isExpanded, onToggle }) {
  const p = product;
  const yearBadge = p.priceYear === '2025' ? <Pill color="amber" size="xs">2025</Pill> : p.priceYear === '2026 YTD' ? <Pill color="blue" size="xs">2026</Pill> : null;
  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full px-5 py-3 flex items-center gap-4 hover:bg-slate-50 transition-colors text-left"
      >
        <div className="text-xs font-bold text-slate-400 w-8">#{p.rank}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-slate-900 text-sm">{p.category}</span>
            {yearBadge}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex gap-3 flex-wrap">
            <span>Global <span className="font-medium text-slate-700">${fmt2(p.avgPriceGlobal)}</span></span>
            <span>Miami <span className="font-medium text-slate-700">${fmt2(p.avgPriceMiami)}</span></span>
            <span>LATAM <span className="font-medium text-slate-700">${fmt2(p.avgPriceLatam)}</span></span>
            <span className="text-blue-700 font-medium">{fmtMoney(p.totalSpent)} spent</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {p.fincaCount === 0 ? (
            <Pill color="slate" size="xs">No finca match</Pill>
          ) : (
            <>
              {p.winners > 0 && <Pill color="blue" size="xs">{p.winners} ✓</Pill>}
              {p.negotiate > 0 && <Pill color="amber" size="xs">{p.negotiate} ⚡</Pill>}
              <span className="text-xs text-slate-400">{p.fincaCount} finca{p.fincaCount > 1 ? 's' : ''}</span>
            </>
          )}
          {isExpanded ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
        </div>
      </button>

      {isExpanded && (
        <div className="bg-slate-50 px-5 py-4 border-t border-slate-100">
          {p.offering.length === 0 ? (
            <div className="text-sm text-slate-500 italic py-3 text-center">
              None of our 10 fincas currently offer <span className="font-semibold not-italic">{p.category}</span>. Source new vendors or skip this product.
            </div>
          ) : (
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                Buyer's reference price (LATAM): <span className="text-slate-900">${fmt2(p.referencePrice)}</span> · {p.offering.length} finca{p.offering.length > 1 ? 's' : ''} offer this category
              </div>
              <div className="space-y-2">
                {p.offering.map((o) => (
                  <FincaOfferRow key={o.name} offer={o} buyerPrice={p.referencePrice} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FincaOfferRow({ offer, buyerPrice }) {
  const s = offer.status;
  const bg = !s ? 'bg-white border-slate-200' :
    s.tag === 'win' ? 'bg-blue-50 border-blue-200' :
    s.tag === 'negotiate' ? 'bg-amber-50 border-amber-200' :
    'bg-rose-50 border-rose-200';
  const cents = s ? Math.abs(s.diff * 100).toFixed(1) : null;

  return (
    <div className={`flex items-center gap-3 p-3 rounded-xl border ${bg}`}>
      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
        <Flower2 size={16} className="text-blue-700" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-slate-900 text-sm">{offer.name}</div>
        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
          <MapPin size={10} /> {offer.country} · {offer.port} · {offer.specialty}
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        <div className="text-lg font-bold text-slate-900">${fmt2(offer.fincaPrice)}</div>
        <div className="text-xs text-slate-500">vs ${fmt2(buyerPrice)} buyer</div>
      </div>
      <div className="flex-shrink-0 min-w-[180px] text-right">
        {s && s.tag === 'win' && (
          <div>
            <Pill color="blue">CLOSE THE DEAL</Pill>
            <div className="text-xs text-blue-700 mt-1 font-medium">
              {cents}¢ under buyer's price
            </div>
          </div>
        )}
        {s && s.tag === 'negotiate' && (
          <div>
            <Pill color="amber">NEGOTIATE</Pill>
            <div className="text-xs text-amber-700 mt-1 font-medium">
              Ask finca to drop {cents}¢
            </div>
          </div>
        )}
        {s && s.tag === 'expensive' && (
          <div>
            <Pill color="rose">TOO HIGH</Pill>
            <div className="text-xs text-rose-700 mt-1 font-medium">
              {s.pct.toFixed(0)}% above buyer
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function VendorCatalog() {
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h2 className="text-lg font-bold text-slate-900">Vendor Catalog</h2>
        <p className="text-sm text-slate-500 mt-0.5">10 fincas with their portfolio of categories and offering prices · MOCK DATA pending Snowflake integration</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {FINCAS.map((f) => (
          <div key={f.name} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="font-bold text-slate-900">{f.name}</div>
                <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                  <MapPin size={10} /> {f.country} · {f.port}
                </div>
              </div>
              <Pill color="blue">{f.specialty}</Pill>
            </div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              {Object.keys(f.products).length} categories
            </div>
            <div className="space-y-1.5">
              {Object.entries(f.products).map(([cat, price]) => (
                <div key={cat} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">{cat}</span>
                  <span className="font-semibold text-blue-700">${fmt2(price)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExpansionView({ buyersList, selectedBuyer, setSelectedBuyer, buyerData, expansionCandidates }) {
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex items-start gap-2 mb-2">
          <Sparkles size={20} className="text-violet-600 flex-shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Portfolio Expansion</h2>
            <p className="text-sm text-slate-500 mt-0.5">Find products our fincas offer that a buyer hasn't bought yet — pitch these to widen their portfolio</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          <span className="text-sm text-slate-600 font-medium">Buyer:</span>
          <select
            value={selectedBuyer || ''}
            onChange={(e) => setSelectedBuyer(e.target.value || null)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[280px]"
          >
            <option value="">Select a buyer…</option>
            {buyersList.slice(0, 200).map((b) => (
              <option key={b.name} value={b.name}>{b.name} · {fmtMoneyShort(b.displayTotal)}</option>
            ))}
          </select>
        </div>
      </div>

      {!buyerData ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center">
          <Sparkles size={32} className="mx-auto text-slate-300 mb-3" />
          <div className="text-sm text-slate-500">Pick a buyer to see expansion opportunities</div>
        </div>
      ) : expansionCandidates.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center">
          <CheckCircle2 size={32} className="mx-auto text-blue-500 mb-3" />
          <div className="text-sm text-slate-700 font-medium">{buyerData.name} already buys every category our fincas offer</div>
        </div>
      ) : (
        <div className="space-y-3">
          {expansionCandidates.map((c) => (
            <div key={c.category} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
              <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Flower2 size={16} className="text-blue-700" />
                    <span className="font-bold text-slate-900">{c.category}</span>
                    <Pill color="violet" size="xs">NEW for buyer</Pill>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {c.fincas.length} finca{c.fincas.length > 1 ? 's' : ''} offering · price range ${fmt2(c.minPrice)} – ${fmt2(c.maxPrice)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {c.fincas.map((f) => (
                  <div key={f.name} className="flex items-center justify-between bg-slate-50 rounded-lg p-3">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{f.name}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><MapPin size={10} /> {f.country}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-blue-700">${fmt2(f.price)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VerifyView({ verification }) {
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex items-start gap-2 mb-2">
          <CheckCircle2 size={20} className="text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Snowflake ↔ CSV verification</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Live pull from <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">PRODUCTION.ANALYTICS.PROCUREMENT_DETAILS</span> using Metabase Q2353 logic.
              Top 5 categories for Kennicott Brothers Company (2026 YTD prices).
            </p>
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-500 bg-slate-50 rounded-lg p-3 leading-relaxed">
          <span className="font-semibold text-slate-700">Filter:</span> ks_flag = TRUE · 2025 calendar year for total spent · 2026 YTD overrides for prices ·
          MIAMI = port_origin ILIKE ('MI%','MIA%','FL%') · LATAM = port_origin ILIKE ('bgt%','bog%','ec%','uio%','col%','per%' …)
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto scroll-smooth">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th rowSpan={2} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider border-r border-slate-200">Category</th>
                <th colSpan={3} className="text-center px-4 py-2 text-xs font-semibold text-sky-700 uppercase tracking-wider bg-sky-50 border-r border-slate-200">Snowflake (live)</th>
                <th colSpan={3} className="text-center px-4 py-2 text-xs font-semibold text-blue-700 uppercase tracking-wider bg-blue-50 border-r border-slate-200">CSV / hosted JSON</th>
                <th colSpan={3} className="text-center px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Match</th>
              </tr>
              <tr>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-sky-50">Global</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-sky-50">Miami</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-sky-50 border-r border-slate-200">LATAM</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-blue-50">Global</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-blue-50">Miami</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-slate-500 bg-blue-50 border-r border-slate-200">LATAM</th>
                <th className="text-center px-3 py-2 text-xs font-medium text-slate-500">Glb</th>
                <th className="text-center px-3 py-2 text-xs font-medium text-slate-500">Mia</th>
                <th className="text-center px-3 py-2 text-xs font-medium text-slate-500">Ltm</th>
              </tr>
            </thead>
            <tbody>
              {verification.merged.map((m, i) => (
                <tr key={m.category} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                  <td className="px-4 py-3 border-r border-slate-200">
                    <span className="text-xs text-slate-400 mr-2">#{m.snowflake.rank}</span>
                    <span className="font-semibold text-slate-900 text-sm">{m.category}</span>
                  </td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-sky-700">${fmt2(m.snowflake.avgPriceGlobal)}</td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-sky-700">${fmt2(m.snowflake.avgPriceMiami)}</td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-sky-700 border-r border-slate-200">${fmt2(m.snowflake.avgPriceLatam)}</td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-blue-700">{m.csv ? '$' + fmt2(m.csv.avgPriceGlobal) : '—'}</td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-blue-700">{m.csv?.avgPriceMiami != null ? '$' + fmt2(m.csv.avgPriceMiami) : '—'}</td>
                  <td className="text-right px-3 py-3 text-sm font-mono text-blue-700 border-r border-slate-200">{m.csv?.avgPriceLatam != null ? '$' + fmt2(m.csv.avgPriceLatam) : '—'}</td>
                  <td className="text-center px-2 py-3"><MatchBadge snow={m.snowflake.avgPriceGlobal} csv={m.csv?.avgPriceGlobal} /></td>
                  <td className="text-center px-2 py-3"><MatchBadge snow={m.snowflake.avgPriceMiami} csv={m.csv?.avgPriceMiami} /></td>
                  <td className="text-center px-2 py-3"><MatchBadge snow={m.snowflake.avgPriceLatam} csv={m.csv?.avgPriceLatam} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
