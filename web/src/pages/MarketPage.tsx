import {useEffect,useMemo,useState} from 'react';
import {ArrowLeft,Volume2,Search,Info} from 'lucide-react';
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

// Reference prices from the published MoFA SRID sheet of 4 Nov 2025, shown only
// when the live import has nothing. Their age is computed, never hard-coded.
const daysSince = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(`${iso}T12:00`).getTime()) / 86400000));
const BENCHMARK_PRICES: PriceRecord[] = [
  { source: 'MoFA SRID Benchmark', crop: 'Maize', market: 'Kejetia (Kumasi)', observedAt: '2025-11-04', price: 4.5, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') },
  { source: 'MoFA SRID Benchmark', crop: 'Cowpea', market: 'Techiman', observedAt: '2025-11-04', price: 12.75, unit: 'kg', priceType: 'wholesale', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') },
  { source: 'MoFA SRID Benchmark', crop: 'Groundnut', market: 'Tamale Central', observedAt: '2025-11-04', price: 14.0, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') },
  { source: 'MoFA SRID Benchmark', crop: 'Sorghum', market: 'Bolgatanga', observedAt: '2025-11-04', price: 6.5, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') },
  { source: 'MoFA SRID Benchmark', crop: 'Cassava', market: 'Kejetia (Kumasi)', observedAt: '2025-11-04', price: 3.8, unit: 'kg', priceType: 'retail', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') },
  { source: 'MoFA SRID Benchmark', crop: 'Soybean', market: 'Tamale Central', observedAt: '2025-11-04', price: 8.5, unit: 'kg', priceType: 'wholesale', currency: 'GHS', stale: true, daysOld: daysSince('2025-11-04') }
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

  // Profit estimate inputs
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

  const cedi = (n: number, digits = 0) =>
    `GH₵ ${n.toLocaleString('en-GH', {minimumFractionDigits: digits, maximumFractionDigits: digits})}`;
  const shown = useMemo(() => markets.filter(p => {
    const matchCrop = !searchCrop || p.crop.toLowerCase().includes(searchCrop.trim().toLowerCase());
    const matchMarket = !searchMarket || p.market.toLowerCase().includes(searchMarket.trim().toLowerCase());
    return matchCrop && matchMarket;
  }), [markets, searchCrop, searchMarket]);
  const usingReference = markets.length > 0 && markets.every(p => p.source === 'MoFA SRID Benchmark');
  const latest = markets.reduce((d, p) => (p.observedAt > d ? p.observedAt : d), '');
  const latestLabel = latest ? new Date(`${latest}T12:00`).toLocaleDateString('en-GH', {day: 'numeric', month: 'short', year: 'numeric'}) : '';

  return (
    <div className="market-income-page">
      <header className="page-head">
        <button type="button" onClick={onBack} className="page-back">
          <ArrowLeft size={16} aria-hidden="true" /> {t('back')}
        </button>
        <div className="page-head-row">
          <div>
            <h1>{t('marketPrices')}</h1>
            <p className="page-head-sub">
              Ministry of Food and Agriculture (SRID) market survey{latestLabel ? `, recorded ${latestLabel}` : ''}.
            </p>
          </div>
          <button type="button" className={`page-head-action ${speaking ? 'speaking' : ''}`} onClick={speakPrices}>
            <Volume2 size={16} aria-hidden="true" />
            <span>{speaking ? 'Reading…' : 'Read prices aloud'}</span>
          </button>
        </div>
      </header>

      <div className="market-layout">
        <section className="home-card market-prices-section" aria-labelledby="commodity-prices-title">
          <div className="market-section-head">
            <h2 id="commodity-prices-title">{t('marketPricesTitle')}</h2>
            <div className="market-filter-bar">
              <label className="filter-input-wrap">
                <Search size={16} className="search-icon" aria-hidden="true" />
                <input
                  type="search"
                  value={searchCrop}
                  onChange={e => setSearchCrop(e.target.value)}
                  placeholder="Crop"
                  className="market-filter-input"
                  aria-label="Filter prices by crop name"
                />
              </label>
              <label className="filter-input-wrap">
                <input
                  type="search"
                  value={searchMarket}
                  onChange={e => setSearchMarket(e.target.value)}
                  placeholder="Market"
                  className="market-filter-input"
                  aria-label="Filter prices by market"
                />
              </label>
            </div>
          </div>

          {usingReference && (
            <p className="market-source-note">
              Live prices could not be loaded, so these are the last published MoFA SRID figures
              {latestLabel ? ` (${latestLabel}, ${daysSince(latest)} days ago)` : ''}. Check with local buyers before selling.
            </p>
          )}
          {notice && !usingReference && <p className="market-source-note">{notice}</p>}
          {error && <Status type="error">{error}</Status>}

          <div className="price-table-wrap">
            <table className="price-table">
              <caption className="sr-only">Crop prices by market. Choose a row to use its price in the profit estimate.</caption>
              <thead>
                <tr>
                  <th scope="col">Crop</th>
                  <th scope="col">Market</th>
                  <th scope="col">Sale type</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col" className="num">Recorded</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item, idx) => {
                  const active = selectedCrop === item.crop && customPrice === item.price;
                  return (
                    <tr key={`${item.crop}-${item.market}-${idx}`} className={active ? 'is-active' : ''}>
                      <th scope="row">
                        <button
                          type="button"
                          className="price-row-btn"
                          aria-pressed={active}
                          onClick={() => {
                            handleSelectCrop(item.crop);
                            setCustomPrice(item.price);
                          }}
                        >
                          {item.crop}
                        </button>
                      </th>
                      <td>{item.market}</td>
                      <td className="cap">{item.priceType}</td>
                      <td className="num">{cedi(item.price, 2)}<small> / {item.unit}</small></td>
                      <td className="num muted">{new Date(`${item.observedAt}T12:00`).toLocaleDateString('en-GH', {day: 'numeric', month: 'short', year: 'numeric'})}</td>
                    </tr>
                  );
                })}
                {!shown.length && (
                  <tr>
                    <td colSpan={5} className="muted">{busy ? 'Loading prices…' : 'No prices match those filters.'}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="home-card margin-calculator-section" aria-labelledby="calc-title">
          <h2 id="calc-title">Profit estimate</h2>
          <p className="section-subtext">Pick a crop or a price row, then change the numbers to match your farm.</p>

          <div className="calc-crop-pills" role="group" aria-label="Crop">
            {Object.keys(CROP_BENCHMARKS).map(c => (
              <button
                key={c}
                type="button"
                className={`calc-crop-pill ${selectedCrop === c ? 'active' : ''}`}
                aria-pressed={selectedCrop === c}
                onClick={() => handleSelectCrop(c)}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="calc-fields">
            <label>
              <span>Land (acres)</span>
              <input type="number" min="0.1" step="0.5" value={areaAcres}
                onChange={e => setAreaAcres(Math.max(0.1, Number(e.target.value) || 0))} />
            </label>
            <label>
              <span>Harvest (kg per acre)</span>
              <input type="number" min="0" step="50" value={customYield}
                onChange={e => setCustomYield(Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <label>
              <span>Costs (GH₵ per acre)</span>
              <input type="number" min="0" step="50" value={customCost}
                onChange={e => setCustomCost(Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <label>
              <span>Price (GH₵ per kg)</span>
              <input type="number" min="0" step="0.25" value={customPrice}
                onChange={e => setCustomPrice(Math.max(0, Number(e.target.value) || 0))} />
            </label>
          </div>

          <dl className="calc-result">
            <div className="calc-result-main">
              <dt>Estimated profit</dt>
              <dd className={netMargin < 0 ? 'neg' : ''}>{cedi(netMargin)}</dd>
              <dd className="calc-result-sub">{cedi(marginPerAcre)} per acre</dd>
            </div>
            <div>
              <dt>Sales</dt>
              <dd>{cedi(totalRevenue)}</dd>
            </div>
            <div>
              <dt>Costs</dt>
              <dd>{cedi(totalCost)}</dd>
            </div>
          </dl>
          <p className="farmer-footnote">
            <Info size={15} aria-hidden="true" />
            <span>Starting harvest and cost figures are rough examples, not measurements. {t('marketFootnote')}</span>
          </p>
        </section>
      </div>
    </div>
  );
}
