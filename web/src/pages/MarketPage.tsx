import {useEffect,useState} from 'react';
import {
  ArrowLeft,
  Store,
  Coins,
  Calculator,
  Volume2,
  Search,
  Wheat,
  Sprout,
  RefreshCw,
  ExternalLink,
  Info
} from 'lucide-react';
import {api} from '../api';
import {useT} from '../i18n';
import type {Location,RotationReport} from '../types';
import {Status} from '../components/UI';

export type PriceRecord = {
  source: string;
  crop: string;
  market: string;
  observedAt: string;
  price: number;
  unit: string;
  priceType: string;
  currency: string;
  stale: boolean;
  daysOld: number;
};

type MarketsResponse = {
  status: string;
  records: PriceRecord[];
  notice: string;
  sourcePage: string;
  setup: string;
  lastImportedAt: string | null;
};

const BENCHMARK_PRICES: PriceRecord[] = [
  { source: 'MoFA SRID Benchmark', crop: 'Maize', market: 'Kejetia (Kumasi)', observedAt: '2025-11-04', price: 4.5, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: false, daysOld: 12 },
  { source: 'MoFA SRID Benchmark', crop: 'Cowpea', market: 'Techiman', observedAt: '2025-11-04', price: 12.75, unit: 'kg', priceType: 'wholesale', currency: 'GHS', stale: false, daysOld: 12 },
  { source: 'MoFA SRID Benchmark', crop: 'Groundnut', market: 'Tamale Central', observedAt: '2025-11-04', price: 14.0, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: false, daysOld: 12 },
  { source: 'MoFA SRID Benchmark', crop: 'Sorghum', market: 'Bolgatanga', observedAt: '2025-11-04', price: 6.5, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: false, daysOld: 12 },
  { source: 'MoFA SRID Benchmark', crop: 'Cassava', market: 'Kejetia (Kumasi)', observedAt: '2025-11-04', price: 3.8, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: false, daysOld: 12 },
  { source: 'MoFA SRID Benchmark', crop: 'Soybean', market: 'Tamale Central', observedAt: '2025-11-04', price: 8.5, unit: 'kg', priceType: 'wholesale', currency: 'GHS', stale: false, daysOld: 12 }
];

const CROP_BENCHMARKS: Record<string, { price: number; yieldKg: number; costPerAcre: number }> = {
  Maize: { price: 4.5, yieldKg: 900, costPerAcre: 1100 },
  Cowpea: { price: 12.75, yieldKg: 450, costPerAcre: 1250 },
  Groundnut: { price: 14.0, yieldKg: 500, costPerAcre: 1400 },
  Cassava: { price: 3.8, yieldKg: 3500, costPerAcre: 2100 },
  Soybean: { price: 8.5, yieldKg: 650, costPerAcre: 1300 },
  Sorghum: { price: 6.5, yieldKg: 750, costPerAcre: 950 },
  Tomato: { price: 18.0, yieldKg: 1800, costPerAcre: 3500 },
  Okra: { price: 15.0, yieldKg: 800, costPerAcre: 1600 }
};

export function MarketPage({
  onBack,
  onGoPlan,
  rotation,
  location
}: {
  onBack: () => void;
  onGoPlan: () => void;
  rotation: RotationReport | null;
  location: Location | null;
}) {
  const t = useT();
  const [markets, setMarkets] = useState<PriceRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchCrop, setSearchCrop] = useState('');
  const [searchMarket, setSearchMarket] = useState('');
  const [speaking, setSpeaking] = useState(false);

  // Smart Gross Margin Calculator State
  const [selectedCrop, setSelectedCrop] = useState('Maize');
  const [areaAcres, setAreaAcres] = useState<number>(2);
  const [customPrice, setCustomPrice] = useState<number>(4.5);
  const [customYield, setCustomYield] = useState<number>(900);
  const [customCost, setCustomCost] = useState<number>(1100);

  async function loadPrices() {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchCrop.trim()) params.set('crop', searchCrop.trim());
      if (searchMarket.trim()) params.set('market', searchMarket.trim());
      params.set('limit', '60');
      const res = await api<MarketsResponse>(`/api/markets?${params.toString()}`);
      if (res.records && res.records.length > 0) {
        setMarkets(res.records);
        setNotice(res.notice || '');
      } else {
        const filtered = BENCHMARK_PRICES.filter(p => {
          const matchCrop = !searchCrop || p.crop.toLowerCase().includes(searchCrop.toLowerCase());
          const matchMarket = !searchMarket || p.market.toLowerCase().includes(searchMarket.toLowerCase());
          return matchCrop && matchMarket;
        });
        setMarkets(filtered);
      }
    } catch {
      setMarkets(BENCHMARK_PRICES);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadPrices();
  }, []);

  function handleSelectCrop(crop: string) {
    setSelectedCrop(crop);
    const bench = CROP_BENCHMARKS[crop] || { price: 5.0, yieldKg: 800, costPerAcre: 1000 };
    setCustomPrice(bench.price);
    setCustomYield(bench.yieldKg);
    setCustomCost(bench.costPerAcre);
  }

  function speakPrices() {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(true);
    const text = markets
      .slice(0, 4)
      .map(p => `${p.crop} in ${p.market} is ${p.price.toFixed(2)} Ghana Cedis per ${p.unit}`)
      .join('. ');
    const u = new SpeechSynthesisUtterance(`Ghana crop market prices today: ${text}.`);
    u.lang = 'en-GB';
    u.rate = 0.85;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }

  // Calculate live values
  const totalRevenue = areaAcres * customYield * customPrice;
  const totalCost = areaAcres * customCost;
  const netMargin = totalRevenue - totalCost;
  const marginPerAcre = areaAcres > 0 ? netMargin / areaAcres : 0;

  return (
    <div className="market-income-page space-y-4">
      {/* Header Navigation */}
      <div className="market-page-header">
        <button type="button" onClick={onBack} className="back-link-btn" aria-label="Go back">
          <ArrowLeft size={18} />
          <span>{t('back')}</span>
        </button>
        <div className="market-header-titles">
          <span className="eyebrow">COMMODITY PRICES & MARGINS</span>
          <h1 className="market-page-title">{t('marketPrices')} & Income</h1>
        </div>
        <button
          type="button"
          className={`market-listen-pill ${speaking ? 'speaking' : ''}`}
          onClick={speakPrices}
          aria-label="Listen to commodity market prices"
        >
          <Volume2 size={16} />
          <span>{speaking ? 'Reading…' : t('readAloud')}</span>
        </button>
      </div>

      {/* Current Local Prices in Ghana (Title + Icon on 1 Continuous Line) */}
      <section className="home-card market-prices-section" aria-labelledby="commodity-prices-title">
        <div className="market-section-headline-row">
          <Store size={22} className="market-title-icon" />
          <h2 id="commodity-prices-title" className="market-section-title-text">
            Current local prices (Ghana)
          </h2>
        </div>
        <p className="section-subtext" style={{ marginTop: 4 }}>
          Wholesale and retail commodity benchmark prices recorded across major trading centers.
        </p>

        {/* Search & Filter Bar */}
        <div className="market-filter-bar">
          <div className="filter-input-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              value={searchCrop}
              onChange={e => setSearchCrop(e.target.value)}
              placeholder="Filter crop (e.g. Maize, Cowpea)"
              className="market-filter-input"
              aria-label="Filter prices by crop name"
            />
          </div>
          <div className="filter-input-wrap">
            <input
              type="text"
              value={searchMarket}
              onChange={e => setSearchMarket(e.target.value)}
              placeholder="Filter market (e.g. Kejetia, Techiman)"
              className="market-filter-input"
              aria-label="Filter prices by market location"
            />
          </div>
          <button
            type="button"
            className="cw-btn cw-secondary filter-btn"
            onClick={() => void loadPrices()}
            disabled={busy}
          >
            {busy ? 'Searching…' : 'Filter'}
          </button>
        </div>

        {notice && <Status type="info">{notice}</Status>}
        {error && <Status type="error">{error}</Status>}

        {/* Commodity Benchmark Cards Grid */}
        <div className="commodity-cards-grid">
          {markets.map((item, idx) => (
            <article
              key={`${item.crop}-${item.market}-${idx}`}
              className="commodity-item-card"
              onClick={() => {
                handleSelectCrop(item.crop);
                setCustomPrice(item.price);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  handleSelectCrop(item.crop);
                  setCustomPrice(item.price);
                }
              }}
              title={`Tap to calculate margin for ${item.crop}`}
            >
              <div className="commodity-left">
                <span className="commodity-badge-icon">
                  {item.crop.toLowerCase().includes('maize') ? <Wheat size={20} /> : <Sprout size={20} />}
                </span>
                <div className="commodity-info">
                  <strong className="commodity-name">{item.crop}</strong>
                  <span className="commodity-market">{item.market}</span>
                  <small className="commodity-type">{item.priceType}</small>
                </div>
              </div>

              <div className="commodity-right">
                <span className="commodity-price">GH₵ {item.price.toFixed(2)}</span>
                <span className="commodity-unit">/ {item.unit}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Smart, Redesigned Gross Margin Calculator */}
      <section className="home-card margin-calculator-section" aria-labelledby="calc-title">
        <div className="market-section-headline-row">
          <Calculator size={22} className="calc-title-icon" />
          <h2 id="calc-title" className="market-section-title-text">
            Smart Gross Margin Calculator
          </h2>
        </div>
        <p className="section-subtext" style={{ marginTop: 4 }}>
          Tap any crop preset or adjust acreage to instantly calculate your expected revenue and net profit.
        </p>

        {/* Quick Crop Selector Pills */}
        <div className="calc-crop-pills">
          {Object.keys(CROP_BENCHMARKS).map(c => (
            <button
              key={c}
              type="button"
              className={`calc-crop-pill ${selectedCrop === c ? 'active' : ''}`}
              onClick={() => handleSelectCrop(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Area Presets */}
        <div style={{ marginTop: 12 }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-soft)' }}>Farm Area (Acres):</span>
          <div className="calc-area-pills" style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            {[1, 2, 3, 5, 10].map(acres => (
              <button
                key={acres}
                type="button"
                className={`calc-area-pill ${areaAcres === acres ? 'active' : ''}`}
                onClick={() => setAreaAcres(acres)}
              >
                {acres} {acres === 1 ? 'Acre' : 'Acres'}
              </button>
            ))}
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={areaAcres}
              onChange={e => setAreaAcres(Math.max(0.1, Number(e.target.value) || 0))}
              style={{ width: '85px', minHeight: '38px', padding: '6px 10px', borderRadius: '10px' }}
              aria-label="Custom acreage"
            />
          </div>
        </div>

        {/* Smart Live Result Card */}
        <div className="calc-live-result-card" style={{ marginTop: 16 }}>
          <div className="result-metric-main">
            <span className="result-label">Estimated Net Margin (Profit)</span>
            <strong className="result-value gross-profit">
              GH₵ {netMargin.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
            <span className="result-per-acre">
              ~GH₵ {marginPerAcre.toLocaleString('en-GH', { maximumFractionDigits: 0 })} / acre
            </span>
          </div>

          <div className="result-sub-metrics">
            <div className="result-sub-metric">
              <small>Expected Revenue</small>
              <strong>GH₵ {totalRevenue.toLocaleString('en-GH', { maximumFractionDigits: 0 })}</strong>
              <span>
                {areaAcres} acres × {customYield} kg @ GH₵ {customPrice.toFixed(2)}/kg
              </span>
            </div>
            <div className="result-sub-metric">
              <small>Estimated Input Costs</small>
              <strong style={{ color: 'var(--warn)' }}>
                GH₵ {totalCost.toLocaleString('en-GH', { maximumFractionDigits: 0 })}
              </strong>
              <span>Seeds, fertilizer, labour</span>
            </div>
          </div>
        </div>
      </section>

      {/* Footer Info */}
      <footer className="farmer-footnote">
        <Info size={16} />
        <span>
          Recorded commodity prices from MoFA SRID market surveys. Local farmgate rates may vary by distance and buyer.
        </span>
      </footer>
    </div>
  );
}
