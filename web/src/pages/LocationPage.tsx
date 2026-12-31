import {useT} from '../i18n';
import {useState,useRef} from 'react';
import type {FormEvent} from 'react';
import {MapPin,LocateFixed,Search,Map,Satellite} from 'lucide-react';
import {api,query} from '../api';
import type {Location,Place} from '../types';
import {Button,Field,FieldError,NavButtons,Panel,Status} from '../components/UI';
import {goToFirstProblem} from '../validation';

type Props={
  location:Location|null;
  onSelect:(l:Location)=>void;
  onNext:()=>void;
  /** Left out when an existing farm's place is being changed. */
  farmName?:string;
  onFarmName:(name:string)=>void;
  busy:boolean;
  error:string;
  onGoToMap:()=>void;
};

/** Towns with saved NASA POWER data (data/demo), chosen to show how the seasons differ. */
const DEMO_TOWNS = [
  {id: 'tamale', town: 'Tamale', label: 'Tamale, Northern Region (demo)', latitude: 9.40, longitude: -0.84, note: 'One rainy season'},
  {id: 'techiman', town: 'Techiman', label: 'Techiman, Bono East (demo)', latitude: 7.59, longitude: -1.93, note: 'Two rainy seasons'},
  {id: 'ho', town: 'Ho', label: 'Ho, Volta (demo)', latitude: 6.60, longitude: 0.47, note: 'Two seasons, short second one'},
];

export function LocationPage({location, onSelect, onNext, farmName, onFarmName, busy: saving, error: setupError, onGoToMap}: Props) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [townError, setTownError] = useState('');
  const [tried, setTried] = useState(false);
  const [nameLeft, setNameLeft] = useState(false);
  const t = useT();
  const gpsRequest = useRef(false);
  const naming = farmName !== undefined;
  const townProblem = location ? townError
    : townError || (tried ? "Show us where your farm is first. Use your phone's location, draw it on the map, or search for your town here." : '');

  function next() {
    if (location && !(naming && !farmName.trim())) return onNext();
    setTried(true);
    goToFirstProblem();
  }

  async function locate() {
    if (gpsRequest.current) return;
    gpsRequest.current = true;
    setError('');
    if (!navigator.geolocation || !window.isSecureContext) {
      setError("We couldn't get your location. Try searching for your town below instead.");
      gpsRequest.current = false;
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const {latitude, longitude} = pos.coords;
        onSelect({latitude, longitude, label: null, source: 'GPS'});
        try {
          const place = await api<{label: string}>(`/api/reverse?lat=${latitude}&lon=${longitude}`, {}, 25000);
          onSelect({latitude, longitude, label: place.label || null, source: 'GPS'});
        } catch {
          setError("We found your location, but couldn't get the town name. You can still carry on.");
        } finally {
          setBusy(false);
          gpsRequest.current = false;
        }
      },
      () => {
        setError("Location access didn't work. No worries, you can search for your town below.");
        setBusy(false);
        gpsRequest.current = false;
      },
      {enableHighAccuracy: false, timeout: 13000}
    );
  }

  async function searchTown(e: FormEvent) {
    e.preventDefault();
    if (search.trim().length < 2) {
      setTownError('Type at least two letters to find your town.');
      goToFirstProblem();
      return;
    }
    setBusy(true);
    setError('');
    setTownError('');
    setResults([]);
    try {
      const data = await api<{results: Place[]}>(`/api/geocode?q=${query(search.trim())}`, {}, 25000);
      setResults(data.results);
      if (!data.results.length) setTownError("We couldn't find that town. Try adding the region, like 'Ejisu, Ashanti'.");
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="hero-intro">
        <h1>{t('whereFarm')}</h1>
        <p>{t('locDescription')}</p>
      </div>

      <Panel>
        <div className="section-header">
          <div className="section-icon"><MapPin size={26}/></div>
          <div>
            <h2>{t("Let's find your farm")}</h2>
            <p>{t('Choose one of these ways.')}</p>
          </div>
        </div>

        <div className="location-actions-grid">
          <button type="button" className="action-tile" onClick={locate} disabled={busy}>
            <span className="round-icon"><LocateFixed size={22}/></span>
            <div>
              <strong>{t('gps')}</strong>
              <small>{t('When you are standing on your farm')}</small>
            </div>
          </button>

          <button type="button" className="action-tile action-tile--satellite" onClick={onGoToMap}>
            <span className="round-icon round-icon--satellite"><Satellite size={22} aria-hidden="true"/></span>
            <div>
              <strong>{t('Draw it on the map')}</strong>
              <small>{t('Mark the corners and get its size')}</small>
            </div>
          </button>
        </div>

        <div className="town-search-card">
          <div className="town-search-header">
            <Search size={17} className="town-search-icon"/>
            <h3><label htmlFor="townSearch">{t('Find your town or village')}</label></h3>
          </div>
          <form className="search-row-clean" onSubmit={searchTown}>
            <input
              id="townSearch"
              placeholder="e.g. Ejisu, Techiman, Tamale, Somanya"
              value={search}
              onChange={e => { setSearch(e.target.value); setTownError(''); setTried(false); }}
              aria-invalid={townProblem ? true : undefined}
              aria-describedby={townProblem ? 'townSearch-error' : undefined}
            />
            <Button disabled={busy} type="submit">{t('search')}</Button>
          </form>
          {townProblem && <FieldError id="townSearch-error">{t(townProblem)}</FieldError>}
        </div>

        <div className="demo-towns">
          <p><strong>{t('Showing Agronex to someone?')}</strong> {t("Try a demo town. The climate is real NASA POWER data. The farm is not a real farmer's.")}</p>
          <div className="demo-town-list">
            {DEMO_TOWNS.map(d => (
              <button
                key={d.id}
                type="button"
                aria-pressed={location?.source === 'demo' && location.label === d.label}
                onClick={() => {
                  onSelect({latitude: d.latitude, longitude: d.longitude, label: d.label, source: 'demo'});
                  if (naming) onFarmName(`Demo farm, ${d.town}`);
                  setResults([]);
                  setError('');
                  setTownError('');
                }}
              >
                <strong>{d.town}</strong>
                <small>{t(d.note)}</small>
              </button>
            ))}
          </div>
        </div>

        {results.length > 0 && (
          <div className="search-results" role="group" aria-label={t('Matching places')}>
            {results.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onSelect({...p, source: 'town search'});
                  setResults([]);
                  setError('');
                  setTownError('');
                }}
              >
                <MapPin size={16}/>
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        )}

        {busy && <Status>{t('lookingUp')}</Status>}
        {error && <Status type="warn">{t(error)}</Status>}
        {setupError && <Status type="error">{setupError}</Status>}

        {location && (
          <div className="selected-location">
            <div className="selected-top">
              <span className="round-icon"><Map size={21}/></span>
              <div>
                <small>{t('selectedLocation')}</small>
                <strong>{location.label || t("Your farm's place")}</strong>
                {!location.label && <span>{t(location.source === 'GPS' ? 'Found with your phone' : 'Pinned on the map')}</span>}
              </div>
              <span className="selected-badge">✓ {t('ready')}</span>
            </div>
          </div>
        )}

        {naming && (
          <Field label={t('farmName')} error={(tried || nameLeft) && !farmName.trim() ? t('Give your farm a name, so you can find it again.') : undefined}>
            <input value={farmName} maxLength={60} onBlur={() => setNameLeft(true)} onChange={e => onFarmName(e.target.value)} placeholder="e.g. Ejisu Maize Field"/>
          </Field>
        )}
      </Panel>

      <NavButtons
        next={next}
        nextLabel={t(saving ? 'Saving…' : naming ? 'Save farm and continue' : 'continue')}
        disabled={saving}
      />
    </>
  );
}
