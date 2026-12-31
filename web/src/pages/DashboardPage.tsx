import {cropName,intlLocale,useLanguage,useT} from '../i18n';
import {useDataSaver} from '../dataSaver';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarDays,ChevronDown,ChevronRight,CloudRain,CloudSun,MapPin,RefreshCw,Sprout,Store,Umbrella,Volume2,VolumeX} from 'lucide-react';
import {api,query} from '../api';
import {chosenOption} from '../plan';
import type {Location,Climate,RotationReport,FarmProfile,CatalogCrop} from '../types';
import {SeasonRibbon} from '../components/SeasonRibbon';
import {WeatherStrip} from '../components/WeatherStrip';
import {HowItWorks} from '../components/HowItWorks';
import {dayRainWord,plainWindow,waterWord} from '../farmerWords';
import {usePageSummary,useSpeech} from '../speech';
import {sky} from '../weather';

export type Weather = {
  updatedAt: string | null;
  current: {
    temperatureC: number | null;
    humidity: number | null;
    weatherCode: number | null;
    windKmh?: number | null;
  };
  days: {
    date: string;
    highC?: number | null;
    lowC?: number | null;
    rainMm: number | null;
    rainProbability: number | null;
    weatherCode: number | null;
  }[];
  advisory: {
    title: string;
    message: string;
  };
};

// Maize farm in Northern Ghana, by Ibn Shiraz (CC BY-SA 4.0, Wikimedia Commons).
// Self-hosted so the first screen is fast and works offline. Credit: public/photos/credits.json.
const HERO_PHOTO = '/photos/home-hero-ghana.webp';
const HERO_PHOTO_SMALL = '/photos/home-hero-ghana-720.webp';

const number = (value: number | null | undefined, suffix = '') =>
  typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value)}${suffix}` : '—';

const formatDayName = (value: string, index: number, locale: string, today: string) => {
  if (index === 0) return today;
  return new Date(`${value}T12:00`).toLocaleDateString(locale, { weekday: 'short' });
};

const formatFullDate = (value: string, index: number, t: (k: string, v?: Record<string, string | number>) => string, locale: string) => {
  const d = new Date(`${value}T12:00`);
  const str = d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });
  return index === 0 ? t('todayFull', { date: str }) : str;
};

const getGreeting = (t: (key: string) => string) => {
  const hour = new Date().getHours();
  return hour < 12 ? t('greetingMorning') : hour < 18 ? t('greetingAfternoon') : t('greetingEvening');
};

function WeatherIcon({code,size=24}:{code:number|null|undefined;size?:number}){
  const {icon:Icon,tone}=sky(code);
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" className={`sky-${tone}`}/>;
}

export function DashboardPage({
  location,
  climate,
  rotation,
  answersChanged,
  profile,
  catalog,
  activeFarmName,
  onSwitchFarm,
  onLocation,
  onMap,
  onCrops,
  onPlan,
  onMarkets
}: {
  location: Location | null;
  climate: Climate | null;
  rotation: RotationReport | null;
  answersChanged: boolean;
  profile: FarmProfile | null;
  catalog: CatalogCrop[];
  activeFarmName: string;
  onSwitchFarm: () => void;
  onLocation: () => void;
  onMap: () => void;
  onCrops: () => void;
  onPlan: () => void;
  onMarkets: () => void;
}) {
  const t = useT();
  const uiLanguage = useLanguage();
  const locale = intlLocale(uiLanguage);
  const [dataSaver] = useDataSaver();
  const [weather, setWeather] = useState<Weather | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  const {speaking, message: speechMessage, toggle} = useSpeech('field-note', uiLanguage);

  async function load() {
    if (!location) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<Weather>(`/api/weather?lat=${query(location.latitude)}&lon=${query(location.longitude)}`, {}, 25000);
      if (place.current === spot) setWeather(r);
    } catch (e) {
      if (place.current === spot) {
        setWeather(null);
        setError((e as Error).message);
      }
    } finally {
      if (place.current === spot) setBusy(false);
    }
  }
  // Answers about the farm that was open before are dropped.
  const spot = `${location?.latitude},${location?.longitude}`;
  const place = useRef(spot);
  place.current = spot;
  useEffect(() => {
    setWeather(null);
    setSelectedDayIdx(0);
    void load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load belongs to spot
  }, [spot]);

  const plan = chosenOption(rotation);
  const days = weather?.days || [];
  const activeDay = days[selectedDayIdx] || days[0];
  const updatedLabel = weather?.updatedAt
    ? new Date(weather.updatedAt).toLocaleTimeString(locale, {hour: 'numeric', minute: '2-digit'})
    : null;

  // Resolve crops list for the snapshot
  const rawCropIds = profile?.mustGrow || plan?.seasons.map(s => s.action).filter(a => a !== 'soil_rest') || [];
  const uniqueCropIds = [...new Set(rawCropIds)];
  const displayCrops = uniqueCropIds
    .map(id => cropName(id, catalog.find(c => c.id === id)?.name || id, uiLanguage))
    .slice(0, 3)
    .join(', ');

  // First-year crop for each season, shown inside the season bands.
  const firstYearCrops: Record<number, string> = {};
  plan?.seasons.forEach(s => {
    if (s.year === plan.seasons[0].year && !(s.seasonId in firstYearCrops)) {
      firstYearCrops[s.seasonId] = s.crop ? cropName(s.crop, s.cropName, uiLanguage) : s.cropName;
    }
  });

  // Next crop to plant, straight from the saved plan.
  const nextItem = plan?.seasons.find(s => s.crop);
  const nextPlanting = nextItem
    ? `${cropName(nextItem.crop, nextItem.cropName, uiLanguage)}, ${plainWindow(nextItem.plantingWindow) || nextItem.monthRange} ${nextItem.year}`
    : '';

  // Where today sits in the farm's rainy seasons (from the NASA season record).
  const monthName = (m: number) => new Date(2024, m - 1, 15).toLocaleDateString(locale, {month: 'long'});
  const thisMonth = new Date().getMonth() + 1;
  const seasonsList = climate?.seasons.seasons || [];
  const current = seasonsList.find(s => s.months.includes(thisMonth));
  const upcoming = [...seasonsList].sort(
    (a, b) => ((a.start_month - thisMonth + 12) % 12) - ((b.start_month - thisMonth + 12) % 12)
  )[0];
  const rainsNow = current
    ? t('rainyNow', {month: monthName(current.end_month)})
    : upcoming
    ? t('rainsStart', {month: monthName(upcoming.start_month)})
    : '';

  const farmDisplayName = activeFarmName || location?.label?.split(',')[0] || t('My farm');

  const noteTitle = weather?.advisory.title || t(error ? 'We could not check the weather' : 'Checking the weather for your farm');
  const noteText = weather?.advisory.message || (error ? t('Your plan and your farm details are still here. Try the weather again when you have a connection.') : t('This takes a few seconds.'));
  const fieldNote = `${noteTitle}. ${noteText}`;
  usePageSummary([farmDisplayName, fieldNote, nextPlanting && `${t('nextPlanting')}: ${nextPlanting}`].filter(Boolean).join('. '));

  return (
    <>
      {location?.source === 'demo' && (
      <p className="demo-banner" role="note">
        <strong>{t('Demo farm.')}</strong> {t("The seasons and weather are real data for {{place}}. The farm, crops and plan are an example, not a real farmer's.", {place: location.label?.replace(' (demo)', '') || ''})}
      </p>
    )}
    <div className="eco-home">
      {/* Hero with Natural Greeting and the Farm Picker Button */}
      <section className="eco-hero">
        {!dataSaver && (
          <img
            src={HERO_PHOTO}
            srcSet={`${HERO_PHOTO_SMALL} 720w, ${HERO_PHOTO} 1280w`}
            sizes="(min-width: 64rem) 40vw, 100vw"
            alt="Young maize on a farm in Northern Ghana, with shea trees behind"
          />
        )}
        <div className="eco-hero-shade" />
        <div className="eco-hero-content">
          <button
            type="button"
            className="eco-location"
            onClick={onSwitchFarm}
            aria-haspopup="dialog"
          >
            <MapPin size={15} />
            <span>{farmDisplayName}</span>
            <ChevronDown size={15} aria-hidden="true" />
            <span className="sr-only">{t('switchFarm')}</span>
          </button>
          <div>
            <h1>
              {getGreeting(t)},<br />
              <em>{t('welcomeAgronex')}</em>
            </h1>
            <p>
              {location?.label
                ? t('fieldInsights', {location: location.label})
                : t('healthyHarvestDecisions')}
            </p>
          </div>
        </div>
      </section>

      {!location ? (
        <section className="eco-empty">
          <div className="eco-icon">
            <MapPin />
          </div>
          <div>
            <h2>{t('Start with your field')}</h2>
            <p>{t('Choose a town or use your phone location. We will use it to find your local growing conditions.')}</p>
            <button className="eco-primary" onClick={onLocation}>
              {t('Choose my location')} <ArrowRight />
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Farm Snapshot - Fast info for typical farmer */}
          <section className="home-card farm-summary-card">
            <div className="section-head-simple">
              <h2>{t('farmSnapshot', {name: farmDisplayName})}</h2>
            </div>

            <div className="summary-tiles-grid">
              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <Sprout size={20} />
                </span>
                <div>
                  <small>{t('seasonCrops')}</small>
                  <strong>{displayCrops || t('planningInProgress')}</strong>
                </div>
              </div>

              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <CalendarDays size={20} />
                </span>
                <div>
                  <small>{t('nextPlanting')}</small>
                  <strong>{nextPlanting || t('planningInProgress')}</strong>
                </div>
              </div>

              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <CloudSun size={20} />
                </span>
                <div>
                  <small>{t('rainsLabel')}</small>
                  <strong>{rainsNow || '—'}</strong>
                </div>
              </div>

              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <CloudRain size={20} />
                </span>
                <div>
                  <small>{t('waterAccess')}</small>
                  <strong>
                    {t(waterWord(profile?.water))}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          {/* Today's Field Note / Advisory */}
          <section className="eco-advisory">
            <div className="eco-advisory-top">
              <span className="eco-live">
                <i /> {t('todaysFieldNote')}
              </span>
              <button type="button" onClick={() => void toggle(fieldNote)} className="advisory-listen-btn">
                {speaking ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                <span>{speaking ? t('stop') : t('listen')}</span>
              </button>
            </div>
            <div className="eco-advisory-body">
              <h2>{noteTitle}</h2>
              <p>{noteText}</p>
              <p className="speech-note" role="status">{speechMessage}</p>
            </div>
          </section>

          {/* OpenWeather-Style Interactive Weather Card with Location */}
          <section className="home-card weather-card">
            <div className="weather-card-header">
              <div>
                <span className="eco-overline">{t('fieldWeatherForecast')}</span>
                <div className="weather-location-pill">
                  <MapPin size={14} />
                  <span>{location.label || t('farmArea')}</span>
                </div>
              </div>
              <button
                type="button"
                className="weather-refresh-btn"
                aria-label={t('refreshForecast')}
                disabled={busy}
                onClick={() => void load()}
              >
                <RefreshCw size={17} className={busy ? 'spin' : ''} />
              </button>
            </div>

            {/* Selected Day Feature View */}
            <div className="weather-feature-view">
              <div className="weather-primary-info">
                <span className="weather-selected-date">
                  {activeDay ? formatFullDate(activeDay.date, selectedDayIdx, t, locale) : t('today')}
                </span>
                <div className="weather-temp-row">
                  <WeatherIcon
                    code={activeDay ? activeDay.weatherCode : weather?.current.weatherCode}
                    size={42}
                  />
                  <strong className="weather-temp-num">
                    {selectedDayIdx > 0 && activeDay
                      ? `${number(activeDay.highC, '°')} / ${number(activeDay.lowC, '°')}`
                      : number(weather?.current.temperatureC, '°C')}
                  </strong>
                  <span className="weather-condition-desc">
                    {t(sky(activeDay ? activeDay.weatherCode : weather?.current.weatherCode).label)}
                  </span>
                </div>
              </div>

              {/* Day Key Metrics Grid */}
              <div className="weather-metrics-grid">
                <div className="weather-metric-tile">
                  <CloudRain size={17} className="metric-icon-blue" />
                  <div>
                    <small>{t('rainChance')}</small>
                    <strong>{number(activeDay?.rainProbability, '%')}</strong>
                  </div>
                </div>
                <div className="weather-metric-tile">
                  <Umbrella size={17} className="metric-icon-blue" />
                  <div>
                    <small>{t('rainVolume')}</small>
                    <strong>{t(dayRainWord(activeDay?.rainMm))}</strong>
                  </div>
                </div>
              </div>
            </div>

            {days.length > 0 && (
              <div className="weather-week-section">
                <span className="weather-week-label">{t('sevenDayOutlook')}</span>
                <WeatherStrip
                  days={days}
                  selected={selectedDayIdx}
                  onSelect={setSelectedDayIdx}
                  dayName={(date, i) => formatDayName(date, i, locale, t('today'))}
                  updated={updatedLabel}
                  rainLabel={mm => t(dayRainWord(mm))}
                />
              </div>
            )}

            {error && <p className="eco-error" role="alert">{error}</p>}
          </section>

          {/* Plan preview: the farm's own sequence, not a stock photo. */}
          <section className="home-card eco-plan-preview" aria-labelledby="home-plan-title">
            <div className="plan-preview-head">
              <h2 id="home-plan-title">{plan ? plan.name : t(answersChanged ? 'Your farm answers changed' : 'Make your planting plan')}</h2>
              <button type="button" className="text-link" onClick={plan || answersChanged ? onPlan : onCrops}>
                {t(plan ? 'Open my plan' : answersChanged ? 'Update my plan' : 'Choose crops')} <ArrowRight size={16} />
              </button>
            </div>
            {climate && climate.seasons.seasons.length > 0 && (
              <SeasonRibbon climate={climate} compact bandLabels={firstYearCrops} title={t('Your farm year')} />
            )}
            {plan ? (
              <>
                <ol className="plan-preview-list">
                  {plan.seasons.slice(0, 4).map((s, i) => (
                    <li key={i} className={s.crop ? '' : 'is-rest'}>
                      <small>{s.season} · {s.year}</small>
                      <strong>{s.crop ? cropName(s.crop, s.cropName, uiLanguage) : s.cropName}</strong>
                      <span>{s.monthRange}</span>
                    </li>
                  ))}
                </ol>
                {plan.seasons.length > 4 && (
                  <p className="plan-preview-more">{t('{{count}} more growing seasons in the plan', {count: plan.seasons.length - 4})}</p>
                )}
              </>
            ) : (
              <p className="plan-preview-more">{t(answersChanged ? 'Finish your farm details and we will make a plan from your new answers.' : 'Choose crops and we will plan each rainy season for your farm.')}</p>
            )}
          </section>

          {/* Clean Quick Actions: My fields, Planting plan, Market prices */}
          <section className="eco-quick-actions">
            <button onClick={onMap}>
              <MapPin size={22} />
              <span>
                <strong>{t('My fields')}</strong>
                <small>{t('Map and save your land')}</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button onClick={onPlan}>
              <CalendarDays size={22} />
              <span>
                <strong>{t('Planting plan')}</strong>
                <small>{t(plan ? 'See what to plant and when' : 'Build it step by step')}</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button onClick={onMarkets}>
              <Store size={22} />
              <span>
                <strong>{t('Market prices')}</strong>
                <small>{t('Check prices across Ghana markets')}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          </section>

          <details className="home-card how-details">
            <summary>{t('How Agronex works and where the numbers come from')}</summary>
            <HowItWorks />
          </details>
        </>
      )}
      {!dataSaver && (
        <p className="eco-hero-credit">
          <a href="https://commons.wikimedia.org/wiki/File:Maize_Farm_in_Northern_Ghana.jpg" target="_blank" rel="noreferrer">
            {t('Photo at the top')}: Ibn Shiraz, CC BY-SA 4.0
          </a>
        </p>
      )}
    </div>
    </>
  );
}
