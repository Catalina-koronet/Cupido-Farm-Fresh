'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  Search, ArrowLeft, RefreshCw, ChevronRight, ChevronDown,
  TrendingUp, Building2, Flower2, MapPin,
  Sparkles, Target, AlertCircle, CheckCircle2, Download,
  Handshake, Zap, Calendar
} from 'lucide-react';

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
    return s.includes(',') || s.includes('"') || s.includes('\n') ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const StatCard = ({ label, value, accent = 'dark', icon: Icon, subtitle }) => {
  const bg = { darkest: 'bg-blue-950', dark: 'bg-blue-800', medium: 'bg-blue-600', light: 'bg-blue-500' }[accent];
  return (
    <div className={bg + ' rounded-2xl p-5 text-white shadow-sm'}>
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
    violet: 'bg-violet-100 text-violet-800',
  }[color];
  const sizing = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  return <span className={'inline-flex items-center gap-1 ' + sizing + ' rounded-md font-medium ' + styles}>{children}</span>;
};

const matchStatus = (fincaPrice, buyerPrice) => {
  if (fincaPrice == null || buyerPrice == null) return null;
  const diff = fincaPrice - buyerPrice;
  const pct = buyerPrice > 0 ? (diff / buyerPrice) * 100 : 0;
  if (pct <= 0) return { tag: 'win', label: 'CLOSE THE DEAL', color: 'blue', diff, pct };
  if (pct <= 15) return { tag: 'negotiate', label: 'NEGOTIATE', color: 'amber', diff, pct };
  return { tag: 'expensive', label: 'TOO HIGH', color: 'rose', diff, pct };
};

export default function BuyerMatchTerminal() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [allRows, setAllRows] = useState([]);
  const [metadata, setMetadata] = useState(null);
  const [view, setView] = useState('match');
  const [selectedBuyer, setSelectedBuyer] = useState(null);
  const [expandedProduct, setExpandedProduct] = useState(null);
  const [searchBuyer, setSearchBuyer] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [dataRes, metaRes] = await Promise.all([
          fetch('/data/buyers.json', { cache: 'no-store' }),
          fetch('/data/metadata.json', { cache: 'no-store' }).catch(() => null),
        ]);
        if (!dataRes.ok) throw new Error('Could not load buyers.json');
        const json = await dataRes.json();
        if (metaRes && metaRes.ok) setMetadata(await metaRes.json());

        const rows = json.map((r) => ({
          buyer: (r.company_name || '').trim(),
          industry: (r.industry || '').trim(),
          accountType: (r.account_type || '').trim(),
          status: (r.komet_status || '').trim(),
          buyerTotal2025: parseMoney(r.buyer_total_2025),
          category: (r.category || '').trim(),
          rank: parseInt(r.rank, 10) || null,
          avgPriceGlobal: parseMoney(r.avg_price_global),
          avgPriceMiami: parseMoney(r.avg_price_miami),
          avgPriceLatam: parseMoney(r.avg_price_latam),
          priceYear: (r.price_year || '').trim() || null,
          totalSpent: parseMoney(r.total_spent),
        })).filter((r) => r.buyer);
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
          name: r.buyer, industry: r.industry, accountType: r.accountType,
          status: r.status, buyerTotal2025: r.buyerTotal2025, items: [], totalSpent: 0,
        });
      }
      const b = map.get(r.buyer);
      b.items.push(r);
      b.totalSpent += r.totalSpent || 0;
      if (r.buyerTotal2025 != null && b.buyerTotal2025 == null) b.buyerTotal2025 = r.buyerTotal2025;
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <AlertCircle className="mx-auto mb-3 text-rose-600" size={32} />
          <div className="text-sm text-rose-600 font-semibold mb-2">Could not load data</div>
          <div className="text-xs text-slate-500">{error}</div>
          <div className="text-xs text-slate-500 mt-4">Run <code className="bg-slate-100 px-1 rounded">npm run fetch-data</code> to populate from Snowflake, or trigger the GitHub Action.</div>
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

  const lastUpdated = metadata?.last_updated ? new Date(metadata.last_updated).toLocaleString() : 'unknown';

  return (
    <div className="min-h-screen bg-slate-50" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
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
            <Pill color="blue" size="xs"><Calendar size={10} /> 2025 spend · 2026 prices</Pill>
            <span className="text-xs text-slate-500">Updated: {lastUpdated}</span>
          </div>
        </div>
        <div className="max-w-[1400px] mx-auto px-6 pb-3">
          <div className="inline-flex bg-slate-100 rounded-lg p-1 gap-1">
            {[
              { id: 'match', label: 'Buyer Match', icon: Target },
              { id: 'vendors', label: 'Vendor Catalog', icon: Building2 },
              { id: 'expansion', label: 'Portfolio Expansion', icon: Sparkles },
            ].map((tab) => {
              const active = view === tab.id;
              const Icon = tab.icon;
              return (
                <button key={tab.id} onClick={() => setView(tab.id)}
                  className={'flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ' + (active ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-white/60')}>
                  <Icon size={14} /> {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Buyers" value={totals.buyers} accent="darkest" icon={Building2} subtitle="Wholesalers + Importers + Retailers" />
          <StatCard label="Vendor Fincas" value={totals.vendors} accent="dark" icon={Flower2} subtitle="Pending Snowflake integration" />
          <StatCard label="Tracked Spend 2025" value={fmtMoneyShort(totals.spend)} accent="medium" icon={TrendingUp} subtitle="Calendar year, all categories" />
          <StatCard label="Buyer-Product Pairs" value={totals.rows.toLocaleString()} accent="light" icon={Target} subtitle="Top 50 per buyer" />
        </div>

        {view === 'match' && (
          !selectedBuyer ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Top Buyers</h2>
                  <p className="text-sm text-slate-500 mt-0.5">Pick a buyer to start the morning review · sorted by 2025 procurement spend</p>
                </div>
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="text" placeholder="Search buyer…" value={searchBuyer}
                    onChange={(e) => setSearchBuyer(e.target.value)}
                    className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <div className="overflow-auto" style={{ maxHeight: 600 }}>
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
                      <tr key={b.name} onClick={() => { setSelectedBuyer(b.name); setExpandedProduct(null); }}
                        className="border-t border-slate-100 hover:bg-blue-50/50 cursor-pointer transition-colors">
                        <td className="px-5 py-3 text-sm text-slate-400 font-medium">{i + 1}</td>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-slate-900 text-sm">{b.name}</div>
                          {b.status && <div className="text-xs text-slate-500 mt-0.5">{b.status}</div>}
                        </td>
                        <td className="px-5 py-3">
                          {b.industry ? <Pill color="slate" size="xs">{b.industry.replace('Floral - ', '')}</Pill> : <span className="text-slate-300 text-xs">—</span>}
                        </td>
                        <td className="px-5 py-3 text-sm text-right text-slate-600">{b.categoryCount}</td>
                        <td className="px-5 py-3 text-sm text-right font-semibold text-blue-700">{fmtMoney(b.displayTotal)}</td>
                        <td className="px-5 py-3 text-right"><ChevronRight size={16} className="text-slate-400 ml-auto" /></td>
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
            <BuyerDetail buyer={buyerData} products={productsWithMatches} expansionCandidates={expansionCandidates}
              expandedProduct={expandedProduct} setExpandedProduct={setExpandedProduct}
              onBack={() => { setSelectedBuyer(null); setExpandedProduct(null); }} />
          )
        )}

        {view === 'vendors' && <VendorCatalog />}

        {view === 'expansion' && (
          <ExpansionView buyersList={buyersList} selectedBuyer={selectedBuyer} setSelectedBuyer={setSelectedBuyer}
            buyerData={buyerData} expansionCandidates={expansionCandidates} />
        )}
      </main>

      <footer className="max-w-[1400px] mx-auto px-6 py-4 text-xs text-slate-400 flex items-center justify-between">
        <span>Source: Snowflake (auto-refreshed daily) · {totals.rows.toLocaleString()} rows · {totals.buyers} buyers</span>
        <span>USD · Procurement (purchases, not sales)</span>
      </footer>
    </div>
  );
}

function BuyerDetail({ buyer, products, expansionCandidates, expandedProduct, setExpandedProduct, onBack }) {
  const totalNegotiate = products.reduce((s, p) => s + p.negotiate, 0);
  const totalWinners = products.reduce((s, p) => s + p.winners, 0);

  const exportMatches = () => {
    const rows = [['Rank', 'Category', 'Buyer LATAM', 'Buyer Miami', 'Year', 'Spent', 'Finca', 'Country', 'Finca Price', 'Diff', 'Pct', 'Status']];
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
    downloadCSV(rows, buyer.name.replace(/[^a-z0-9]/gi, '_') + '_match.csv');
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
            <Download size={14} /> Export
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
            <div className="text-xs text-blue-700 uppercase tracking-wider font-semibold flex items-center gap-1"><Handshake size={12} /> Close-the-deal</div>
            <div className="text-xl font-bold text-blue-700 mt-1">{totalWinners}</div>
            <div className="text-xs text-blue-600 mt-0.5">finca offers ≤ buyer's price</div>
          </div>
          <div className="bg-amber-50 rounded-xl p-4">
            <div className="text-xs text-amber-700 uppercase tracking-wider font-semibold flex items-center gap-1"><Zap size={12} /> Negotiation upside</div>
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
            <ProductRow key={p.category} product={p} isExpanded={expandedProduct === p.category}
              onToggle={() => setExpandedProduct(expandedProduct === p.category ? null : p.category)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ProductRow({ product, isExpanded, onToggle }) {
  const p = product;
  const yearBadge = p.priceYear === '2025' ? <Pill color="amber" size="xs">2025</Pill> : p.priceYear === '2026 YTD' ? <Pill color="blue" size="xs">2026</Pill> : null;
  return (
    <div>
      <button onClick={onToggle} className="w-full px-5 py-3 flex items-center gap-4 hover:bg-slate-50 transition-colors text-left">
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
          {p.fincaCount === 0 ? <Pill color="slate" size="xs">No finca match</Pill> : (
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
            <div className="text-sm text-slate-500 italic py-3 text-center">No fincas offer {p.category} yet.</div>
          ) : (
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                Reference price (LATAM): <span className="text-slate-900">${fmt2(p.referencePrice)}</span> · {p.offering.length} finca{p.offering.length > 1 ? 's' : ''}
              </div>
              <div className="space-y-2">
                {p.offering.map((o) => <FincaOfferRow key={o.name} offer={o} buyerPrice={p.referencePrice} />)}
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
    <div className={'flex items-center gap-3 p-3 rounded-xl border ' + bg}>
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
        {s && s.tag === 'win' && <div><Pill color="blue">CLOSE THE DEAL</Pill><div className="text-xs text-blue-700 mt-1 font-medium">{cents}¢ under buyer's price</div></div>}
        {s && s.tag === 'negotiate' && <div><Pill color="amber">NEGOTIATE</Pill><div className="text-xs text-amber-700 mt-1 font-medium">Ask finca to drop {cents}¢</div></div>}
        {s && s.tag === 'expensive' && <div><Pill color="rose">TOO HIGH</Pill><div className="text-xs text-rose-700 mt-1 font-medium">{s.pct.toFixed(0)}% above buyer</div></div>}
      </div>
    </div>
  );
}

function VendorCatalog() {
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h2 className="text-lg font-bold text-slate-900">Vendor Catalog</h2>
        <p className="text-sm text-slate-500 mt-0.5">10 fincas · MOCK DATA pending real Snowflake VENDORS integration</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {FINCAS.map((f) => (
          <div key={f.name} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="font-bold text-slate-900">{f.name}</div>
                <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><MapPin size={10} /> {f.country} · {f.port}</div>
              </div>
              <Pill color="blue">{f.specialty}</Pill>
            </div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{Object.keys(f.products).length} categories</div>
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
            <p className="text-sm text-slate-500 mt-0.5">Categories our fincas offer that the buyer hasn't bought yet</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          <span className="text-sm text-slate-600 font-medium">Buyer:</span>
          <select value={selectedBuyer || ''} onChange={(e) => setSelectedBuyer(e.target.value || null)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[280px]">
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
                  <div className="text-xs text-slate-500 mt-1">{c.fincas.length} finca{c.fincas.length > 1 ? 's' : ''} · ${fmt2(c.minPrice)} – ${fmt2(c.maxPrice)}</div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {c.fincas.map((f) => (
                  <div key={f.name} className="flex items-center justify-between bg-slate-50 rounded-lg p-3">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{f.name}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><MapPin size={10} /> {f.country}</div>
                    </div>
                    <div className="text-lg font-bold text-blue-700">${fmt2(f.price)}</div>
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
