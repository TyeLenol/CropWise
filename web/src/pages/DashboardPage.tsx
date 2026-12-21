import {cropName,intlLocale,useLanguage,useT} from '../i18n';
import {useDataSaver} from '../dataSaver';
import {useEffect, useRef, useState} from 'react';
import {ArrowRight,CalendarDays,Cloud,CloudRain,CloudSun,Droplets,MapPin,Mic,RefreshCw,Store,Wind,ChevronRight,ChevronDown,Sun,CloudLightning,Sprout,Umbrella} from 'lucide-react';
import {api,query} from '../api';
import type {Location,Climate,RotationReport,FarmProfile,CatalogCrop} from '../types';
import type {LanguageChoice} from '../components/LanguageGate';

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
    rainMm: number | null;
    rainProbability: number | null;
    weatherCode: number | null;
  }[];
  advisory: {
    title: string;
    message: string;
  };
};

// Self-hosted (Unsplash License) so the first screen is fast and works offline.
const HERO_PHOTO = '/photos/home-hero.webp';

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

function weatherCondition(code: number | null | undefined, t: (key: string) => string): string {
  if (code == null) return t('clearSky');
  if (code === 0) return t('clearSky');
  if (code <= 3) return t('partlyCloudy');
  if (code <= 48) return t('foggyHazy');
  if (code <= 55) return t('lightDrizzle');
  if (code <= 65) return t('rainShowers');
  if (code <= 75) return t('heavyRain');
  if (code >= 95) return t('thunderstorm');
  return t('overcast');
}

function WeatherIcon({code, size = 24}: {code: number | null | undefined; size?: number}) {
  const p = {size, strokeWidth: 1.8, 'aria-hidden': true as const};
  if (code == null) return <Cloud {...p} />;
  if (code < 3) return <Sun {...p} color="#e59819" />;
  if (code < 50) return <CloudSun {...p} color="#78909c" />;
  if (code < 70) return <CloudRain {...p} color="#1e88e5" />;
  return <CloudLightning {...p} color="#f57c00" />;
}

export function DashboardPage({
  location,
  climate,
  rotation,
  profile,
  catalog = [],
  language = 'en',
  activeFarmName,
  onSwitchFarm,
  onLocation,
  onMap,
  onClimate,
  onCrops,
  onPlan,
  onMarkets
}: {
  location: Location | null;
  climate: Climate | null;
  rotation: RotationReport | null;
  profile?: FarmProfile | null;
  catalog?: CatalogCrop[];
  language?: LanguageChoice | null;
  activeFarmName?: string;
  onSwitchFarm?: () => void;
  onLocation: () => void;
  onMap: () => void;
  onClimate: () => void;
  onCrops: () => void;
  onPlan: () => void;
  onMarkets?: () => void;
}) {
  const t = useT();
  const uiLanguage = useLanguage();
  const locale = intlLocale(uiLanguage);
  const [dataSaver] = useDataSaver();
  const [weather, setWeather] = useState<Weather | null>(null);
  const [soilMoisture, setSoilMoisture] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  async function load() {
    if (!location) return;
    setBusy(true);
    setError('');
    try {
      setWeather(
        await api<Weather>(
          `/api/weather?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,
          {},
          25000
        )
      );
    } catch (e) {
      setWeather(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
    if (location) {
      api<{ valueFraction: number }>(
        `/api/model-soil?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,
        {},
        15000
      )
        .then(res => setSoilMoisture(res.valueFraction))
        .catch(() => setSoilMoisture(null));
    }
  }, [location?.latitude, location?.longitude]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  async function speak() {
    if (speaking) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    const title = weather?.advisory?.title || t('todaysFieldNote');
    const msg = weather?.advisory?.message || t('healthyHarvestDecisions');
    let textToRead = `${title}. ${msg}`;

    setSpeaking(true);

    try {
      const targetLang = language || 'en';
      if (targetLang !== 'en') {
        try {
          const transRes = await fetch('/api/language/translate', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({text: textToRead.slice(0, 300), language: targetLang})
          });
          if (transRes.ok) {
            const transData = await transRes.json();
            if (transData.translation) textToRead = transData.translation;
          }
        } catch {
          // Keep text
        }
      }

      // Khaya TTS v2 synthesis
      const res = await fetch('/api/language/speak', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          text: textToRead.slice(0, 800),
          language: targetLang,
          speaker_id: 'female'
        })
      });

      if (!res.ok) {
        // Fallback to static bundled Ghanaian audio if on static host
        const staticFb = await fetch(`/audio/${targetLang}-greeting.mp3`);
        if (staticFb.ok) {
          const blob = await staticFb.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => { setSpeaking(false); URL.revokeObjectURL(url); };
          audio.onerror = () => { setSpeaking(false); URL.revokeObjectURL(url); };
          await audio.play();
          return;
        }
        throw new Error('Khaya speech unavailable');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;

      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };

      await audio.play();
    } catch {
      // Fallback to browser speechSynthesis only if English or device has Akan/Ewe voice installed
      if ('speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices();
        const hasAfricanVoice = language !== 'en' && voices.some(v => v.lang.toLowerCase().startsWith(language === 'tw' ? 'ak' : 'ee'));
        if (language === 'en' || hasAfricanVoice) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(textToRead);
          utterance.lang = language === 'tw' ? 'ak' : language === 'ee' ? 'ee' : 'en-GB';
          utterance.rate = 0.82;
          utterance.onend = () => setSpeaking(false);
          utterance.onerror = () => setSpeaking(false);
          window.speechSynthesis.speak(utterance);
        } else {
          setSpeaking(false);
        }
      } else {
        setSpeaking(false);
      }
    }
  }

  const plan = rotation?.options?.[0];
  const days = weather?.days || [];
  const activeDay = days[selectedDayIdx] || days[0];

  // Resolve crops list for the snapshot
  const rawCropIds = profile?.mustGrow || plan?.seasons.map(s => s.action).filter(a => a !== 'soil_rest') || [];
  const uniqueCropIds = [...new Set(rawCropIds)];
  const displayCrops = uniqueCropIds
    .map(id => cropName(id, catalog.find(c => c.id === id)?.name || id, uiLanguage))
    .slice(0, 3)
    .join(', ');

  const farmDisplayName = activeFarmName || location?.label?.split(',')[0] || 'My Farm';

  return (
    <div className="eco-home">
      {/* Hero with Natural Greeting and the Farm Picker Button */}
      <section className="eco-hero">
        {!dataSaver && <img src={HERO_PHOTO} alt="Lush farm field" />}
        <div className="eco-hero-shade" />
        <div className="eco-hero-content">
          <button
            type="button"
            className="eco-location"
            onClick={onSwitchFarm || onLocation}
            title="Switch active farm"
          >
            <MapPin size={15} />
            <span>{farmDisplayName}</span>
            <ChevronDown size={15} />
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
            <h2>Start with your field</h2>
            <p>Choose a town or use your phone location. We will use it to find your local growing conditions.</p>
            <button className="eco-primary" onClick={onLocation}>
              Choose my location <ArrowRight />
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
                  <Droplets size={20} />
                </span>
                <div>
                  <small>{t('soilMoisture')}</small>
                  <strong>
                    {soilMoisture !== null
                      ? `${(soilMoisture * 100).toFixed(1)}% (${soilMoisture > 0.2 ? t('good') : t('dry')})`
                      : t('notMeasured')}
                  </strong>
                </div>
              </div>

              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <CloudSun size={20} />
                </span>
                <div>
                  <small>{t('airHumidity')}</small>
                  <strong>{number(weather?.current.humidity, '%')}</strong>
                </div>
              </div>

              <div className="summary-tile">
                <span className="summary-tile-icon">
                  <CloudRain size={20} />
                </span>
                <div>
                  <small>{t('waterAccess')}</small>
                  <strong>
                    {profile?.water === 'full_irrigation'
                      ? t('irrigated')
                      : profile?.water === 'some_irrigation'
                      ? t('partialIrrigation')
                      : t('rainFed')}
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
              <button
                type="button"
                aria-label="Listen to today’s field note"
                onClick={speak}
                className="advisory-listen-btn"
              >
                <Mic size={16} />
                <span>{speaking ? t('stop') : t('listen')}</span>
              </button>
            </div>
            <div className="eco-advisory-body">
              <h2>{weather?.advisory.title || 'Preparing your local guidance'}</h2>
              <p>{weather?.advisory.message || 'We are checking the weather around your farm.'}</p>
            </div>
          </section>

          {/* OpenWeather-Style Interactive Weather Card with Location */}
          <section className="home-card weather-card">
            <div className="weather-card-header">
              <div>
                <span className="eco-overline">{t('fieldWeatherForecast')}</span>
                <div className="weather-location-pill">
                  <MapPin size={14} />
                  <span>{location?.label || 'Your farm area'}</span>
                </div>
              </div>
              <button
                type="button"
                className="weather-refresh-btn"
                aria-label="Refresh weather"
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
                    code={activeDay?.weatherCode ?? weather?.current.weatherCode}
                    size={42}
                  />
                  <strong className="weather-temp-num">
                    {number(weather?.current.temperatureC, '°C')}
                  </strong>
                  <span className="weather-condition-desc">
                    {weatherCondition(activeDay?.weatherCode ?? weather?.current.weatherCode, t)}
                  </span>
                </div>
              </div>

              {/* Day Key Metrics Grid */}
              <div className="weather-metrics-grid">
                <div className="weather-metric-tile">
                  <Droplets size={17} className="metric-icon-blue" />
                  <div>
                    <small>{t('airHumidity')}</small>
                    <strong>{number(weather?.current.humidity, '%')}</strong>
                  </div>
                </div>
                <div className="weather-metric-tile">
                  <CloudRain size={17} className="metric-icon-blue" />
                  <div>
                    <small>{t('rainChance')}</small>
                    <strong>{number(activeDay?.rainProbability, '%')}</strong>
                  </div>
                </div>
                <div className="weather-metric-tile">
                  <Wind size={17} className="metric-icon-green" />
                  <div>
                    <small>{t('windSpeed')}</small>
                    <strong>{number(weather?.current.windKmh, ' km/h')}</strong>
                  </div>
                </div>
                <div className="weather-metric-tile">
                  <Umbrella size={17} className="metric-icon-blue" />
                  <div>
                    <small>{t('rainVolume')}</small>
                    <strong>{number(activeDay?.rainMm, ' mm')}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* 7-Day Forecast Carousel / Clickable Day Row */}
            {days.length > 0 && (
              <div className="weather-week-section">
                <span className="weather-week-label">{t('sevenDayOutlook')}</span>
                <div className="weather-week-carousel" role="tablist" aria-label="7 day forecast">
                  {days.slice(0, 7).map((d, i) => {
                    const isSelected = i === selectedDayIdx;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className={`weather-day-tile ${isSelected ? 'active' : ''}`}
                        onClick={() => setSelectedDayIdx(i)}
                      >
                        <span className="day-name">{formatDayName(d.date, i, locale, t('today'))}</span>
                        <WeatherIcon code={d.weatherCode} size={22} />
                        <span className="day-rain-prob">
                          {d.rainProbability ? `${Math.round(d.rainProbability)}%` : '0%'}
                        </span>
                        <small className="day-rain-mm">{t('rainAmount',{amount:number(d.rainMm)})}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {error && <p className="eco-error">Weather update unavailable. {error}</p>}
          </section>

          {/* Plan preview: the farm's own sequence, not a stock photo. */}
          <section className="home-card eco-plan-preview" aria-labelledby="home-plan-title">
            <div className="plan-preview-head">
              <h2 id="home-plan-title">{plan ? plan.name : 'Create your next crop plan'}</h2>
              <button type="button" className="text-link" onClick={plan ? onPlan : onCrops}>
                {plan ? 'Open my plan' : 'Choose crops'} <ArrowRight size={16} />
              </button>
            </div>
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
                  <p className="plan-preview-more">+{plan.seasons.length - 4} more growing periods in the plan</p>
                )}
              </>
            ) : (
              <p className="plan-preview-more">Choose crops and we will build a seasonal plan around your farm.</p>
            )}
          </section>

          {/* Clean Quick Actions: My fields, Planting plan, Market prices */}
          <section className="eco-quick-actions">
            <button onClick={onMap}>
              <MapPin size={22} />
              <span>
                <strong>My fields</strong>
                <small>Map and save your land</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button onClick={onPlan}>
              <CalendarDays size={22} />
              <span>
                <strong>Planting plan</strong>
                <small>{plan ? 'See your rotation' : 'Build it step by step'}</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button onClick={onMarkets || onCrops}>
              <Store size={22} />
              <span>
                <strong>Market prices</strong>
                <small>Check prices across Ghana markets</small>
              </span>
              <ChevronRight size={18} />
            </button>
          </section>
        </>
      )}
    </div>
  );
}
