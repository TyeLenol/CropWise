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

/** Prices are only comparable per kilogram. Bags and bunches are never converted by guesswork. */
const perKg = (unit: string) => /^(kg|ghs\/kg|perkg|1kg|kilogram)$/.test(unit.toLowerCase().replace(/\s+/g, ''));
const longDate = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString('en-GH', {day: 'numeric', month: 'short', year: 'numeric'});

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

  // Profit estimate: every figure comes from the farmer or from a recorded price they pick.
  const [selected, setSelected] = useState<PriceRecord | null>(null);
  const [acres, setAcres] = useState('');
  const [harvest, setHarvest] = useState('');
  const [costs, setCosts] = useState('');
  const [price, setPrice] = useState('');

  async function loadPrices() {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchCrop.trim()) params.set('crop', searchCrop.trim());
      if (searchMarket.trim()) params.set('market', searchMarket.trim());
      params.set('limit', '60');
      const res = await api<MarketsResponse>(`/api/markets?${params.toString()}`);
      setMarkets(res.records || []);
      setNotice(res.records?.length ? res.notice : '');
    } catch {
      setMarkets([]);
      setError('We could not load market prices. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadPrices();
  }, []);

  function pick(item: PriceRecord) {
    setSelected(item);
    if (perKg(item.unit)) setPrice(String(item.price));
  }

  function speakPrices() {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(true);
    const text = markets
      .slice(0, 4)
      .map(p => `${p.crop} in ${p.market} is ${p.price.toFixed(2)} Ghana Cedis per ${p.unit}`)
      .join('. ');
    const u = new SpeechSynthesisUtterance(`Market prices recorded on ${latestLabel}: ${text}.`);
    u.lang = 'en-GB';
    u.rate = 0.85;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }

  const [land, yieldKg, costPerAcre, pricePerKg] = [acres, harvest, costs, price].map(v => (v.trim() === '' ? NaN : Number(v)));
  const ready = land > 0 && yieldKg > 0 && costPerAcre >= 0 && pricePerKg > 0;
  const totalRevenue = land * yieldKg * pricePerKg;
  const totalCost = land * costPerAcre;
  const netMargin = totalRevenue - totalCost;

  const cedi = (n: number, digits = 0) =>
    `GH₵ ${n.toLocaleString('en-GH', {minimumFractionDigits: digits, maximumFractionDigits: digits})}`;
  const shown = useMemo(() => markets.filter(p => {
    const matchCrop = !searchCrop || p.crop.toLowerCase().includes(searchCrop.trim().toLowerCase());
    const matchMarket = !searchMarket || p.market.toLowerCase().includes(searchMarket.trim().toLowerCase());
    return matchCrop && matchMarket;
  }), [markets, searchCrop, searchMarket]);
  const latest = markets.reduce((d, p) => (p.observedAt > d ? p.observedAt : d), '');
  const latestLabel = latest ? longDate(latest) : '';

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
              {latestLabel
                ? `Ministry of Food and Agriculture (SRID) market survey, recorded ${latestLabel}.`
                : 'Prices recorded at markets in Ghana, and a calculator for your own figures.'}
            </p>
          </div>
          {markets.length > 0 && <button type="button" className={`page-head-action ${speaking ? 'speaking' : ''}`} onClick={speakPrices}>
            <Volume2 size={16} aria-hidden="true" />
            <span>{speaking ? 'Reading…' : 'Read prices aloud'}</span>
          </button>}
        </div>
      </header>

      <div className="market-layout">
        <section className="home-card market-prices-section" aria-labelledby="commodity-prices-title">
          <div className="market-section-head">
            <h2 id="commodity-prices-title">{t('marketPricesTitle')}</h2>
            {markets.length > 0 && <div className="market-filter-bar">
              <label className="filter-input-wrap">
                <Search size={16} className="search-icon" aria-hidden="true" />
                <input
                  type="search"
                  value={searchCrop}
                  onChange={e => setSearchCrop(e.target.value)}
                  placeholder="Crop"
                  aria-label="Filter prices by crop name"
                />
              </label>
              <label className="filter-input-wrap">
                <input
                  type="search"
                  value={searchMarket}
                  onChange={e => setSearchMarket(e.target.value)}
                  placeholder="Market"
                  aria-label="Filter prices by market"
                />
              </label>
            </div>}
          </div>

          {notice && <p className="market-source-note">{notice}</p>}
          {error && <Status type="error" onRetry={() => void loadPrices()}>{error}</Status>}
          {!busy && !error && !markets.length && (
            <div className="market-empty">
              <strong>No recorded prices to show yet</strong>
              <p>
                We only show prices we can trace to an official record, and none could be loaded right now.
                Ask two or three buyers near you, then use their price in the profit estimate.
              </p>
              <a href="https://srid.mofa.gov.gh/node/18" target="_blank" rel="noreferrer">See the Ministry's price page</a>
            </div>
          )}

          {(busy || markets.length > 0) && <div className="price-table-wrap">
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
                  const active = selected === item;
                  return (
                    <tr key={`${item.crop}-${item.market}-${idx}`} className={active ? 'is-active' : ''}>
                      <th scope="row">
                        <button
                          type="button"
                          className="price-row-btn"
                          aria-pressed={active}
                          onClick={() => pick(item)}
                        >
                          {item.crop}
                        </button>
                      </th>
                      <td>{item.market}</td>
                      <td className="cap">{item.priceType}</td>
                      <td className="num">{cedi(item.price, 2)}<small> / {item.unit}</small></td>
                      <td className="num muted">{longDate(item.observedAt)}</td>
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
          </div>}
        </section>

        <section className="home-card margin-calculator-section" aria-labelledby="calc-title">
          <h2 id="calc-title">Profit estimate</h2>
          <p className="section-subtext">
            Enter your own figures. {markets.length > 0 && 'Choose a price row to use a recorded price per kg.'}
          </p>
          {selected && !perKg(selected.unit) && (
            <p className="market-source-note">
              The {selected.crop} price is per {selected.unit}, so we cannot turn it into a price per kg. Enter a price per kg yourself.
            </p>
          )}

          <div className="calc-fields">
            <label>
              <span>Land (acres)</span>
              <input type="number" inputMode="decimal" min="0" step="any" placeholder="e.g. 2" value={acres} onChange={e => setAcres(e.target.value)} />
            </label>
            <label>
              <span>Harvest (kg per acre)</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={harvest} onChange={e => setHarvest(e.target.value)} />
            </label>
            <label>
              <span>Costs (GH₵ per acre)</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={costs} onChange={e => setCosts(e.target.value)} />
            </label>
            <label>
              <span>Price (GH₵ per kg)</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={price} onChange={e => setPrice(e.target.value)} />
            </label>
          </div>

          <div aria-live="polite">
            {ready ? (
              <dl className="calc-result">
                <div className="calc-result-main">
                  <dt>Estimated profit</dt>
                  <dd className={netMargin < 0 ? 'neg' : ''}>{cedi(netMargin)}</dd>
                  <dd className="calc-result-sub">{cedi(netMargin / land)} per acre</dd>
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
            ) : (
              <p className="calc-waiting">Fill in all four boxes to see your estimate.</p>
            )}
          </div>
          <p className="farmer-footnote">
            <Info size={15} aria-hidden="true" />
            <span>This uses only the figures you enter. Buyers at the farm may pay less than market prices.</span>
          </p>
        </section>
      </div>
    </div>
  );
}
