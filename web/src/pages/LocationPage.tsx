import {useT} from '../i18n';
import {useState,useRef} from 'react';
import type {FormEvent} from 'react';
import {MapPin,LocateFixed,Search,Map,Satellite} from 'lucide-react';
import {api,query} from '../api';
import type {Location,Place} from '../types';
import type {MappedFarm} from './FarmMapPage';
import {Panel,Eyebrow,Button,Field,Status,NavButtons} from '../components/UI';

type Props = {
  location: Location | null;
  onSelect: (l: Location) => void;
  onNext: () => void;
  farmName?: string;
  onFarmName?: (name: string) => void;
  setupError?: string;
  onGoToMap?: () => void;
  onSelectMappedFarm?: (f: MappedFarm, l: Location) => void;
};

/** Towns with saved NASA POWER data (data/demo), chosen to show how the seasons differ. */
const DEMO_TOWNS = [
  {id: 'tamale', town: 'Tamale', label: 'Tamale, Northern Region (demo)', latitude: 9.40, longitude: -0.84, note: 'One rainy season'},
  {id: 'techiman', town: 'Techiman', label: 'Techiman, Bono East (demo)', latitude: 7.59, longitude: -1.93, note: 'Two rainy seasons'},
  {id: 'ho', town: 'Ho', label: 'Ho, Volta (demo)', latitude: 6.60, longitude: 0.47, note: 'Two seasons, short second one'},
];

export function LocationPage({location, onSelect, onNext, farmName, onFarmName, setupError, onGoToMap}: Props) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = useT();
  const gpsRequest = useRef(false);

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
      setError('Type at least two letters to find your town.');
      return;
    }
    setBusy(true);
    setError('');
    setResults([]);
    try {
      const data = await api<{results: Place[]}>(`/api/geocode?q=${query(search.trim())}`, {}, 25000);
      setResults(data.results);
      if (!data.results.length) setError("We couldn't find that town. Try adding the region, like 'Ejisu, Ashanti'.");
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="hero-intro">
        <Eyebrow>YOUR LAND, YOUR FUTURE</Eyebrow>
        <h1>{t('whereFarm')}</h1>
        <p>{t('locDescription')}</p>
      </div>

      <Panel>
        <div className="section-header">
          <div className="section-icon"><MapPin size={26}/></div>
          <div>
            <h2>Let's find your farm</h2>
            <p>Pick how you'd like to set your farm location.</p>
          </div>
        </div>

        {/* 2 Main Options */}
        <div className="location-actions-grid">
          <button type="button" className="action-tile" onClick={locate} disabled={busy}>
            <span className="round-icon"><LocateFixed size={22}/></span>
            <div>
              <strong>Use Phone Location</strong>
              <small>GPS pin from device</small>
            </div>
          </button>

          {onGoToMap ? (
            <button type="button" className="action-tile action-tile--satellite" onClick={onGoToMap}>
              <span className="round-icon round-icon--satellite"><Satellite size={22}/></span>
              <div>
                <strong>Draw on Satellite Map</strong>
                <small>Measure field boundaries</small>
              </div>
            </button>
          ) : (
            <button type="button" className="action-tile" onClick={() => document.getElementById('townSearch')?.focus()}>
              <span className="round-icon"><Search size={22}/></span>
              <div>
                <strong>Find My Town</strong>
                <small>Search Ghana town names</small>
              </div>
            </button>
          )}
        </div>

        {/* Compact Town Search Sub-Section */}
        <div className="town-search-card">
          <div className="town-search-header">
            <Search size={17} className="town-search-icon"/>
            <h4>Find your town or village</h4>
          </div>
          <form className="search-row-clean" onSubmit={searchTown}>
            <input
              id="townSearch"
              aria-label="Search town name"
              placeholder="e.g. Ejisu, Techiman, Tamale, Somanya..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <Button disabled={busy} type="submit">{t('search')}</Button>
          </form>
        </div>

        <div className="demo-towns">
          <p><strong>Showing Agronex to someone?</strong> Try a demo town. The climate is real NASA POWER data; the farm is not a real farmer's.</p>
          <div className="demo-town-list">
            {DEMO_TOWNS.map(d => (
              <button
                key={d.id}
                type="button"
                aria-pressed={location?.source === 'demo' && location.label === d.label}
                onClick={() => {
                  onSelect({latitude: d.latitude, longitude: d.longitude, label: d.label, source: 'demo'});
                  onFarmName?.(`Demo farm, ${d.town}`);
                  setResults([]);
                  setError('');
                }}
              >
                <strong>{d.town}</strong>
                <small>{d.note}</small>
              </button>
            ))}
          </div>
        </div>

        {results.length > 0 && (
          <div className="search-results" aria-label="Matching places" style={{marginBottom: 14}}>
            {results.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onSelect({...p, source: 'town search'});
                  setResults([]);
                  setError('');
                }}
              >
                <MapPin size={16}/>
                <span>{p.label}<small>{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</small></span>
              </button>
            ))}
          </div>
        )}

        {busy && <Status>{t('lookingUp')}</Status>}
        {error && <Status type="warn">{error}</Status>}
        {setupError && <Status type="error">{setupError}</Status>}

        {location && (
          <div className="selected-location">
            <div className="selected-top">
              <span className="round-icon"><Map size={21}/></span>
              <div>
                <small>{t('selectedLocation')}</small>
                <strong>{location.label || "Your farm's location"}</strong>
                <span>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</span>
              </div>
              <span className="selected-badge">✓ {t('ready')}</span>
            </div>
          </div>
        )}

        {onFarmName && (
          <div style={{marginTop: 14}}>
            <Field label="What do you call this farm?">
              <input
                value={farmName || ''}
                maxLength={60}
                onChange={event => onFarmName(event.target.value)}
                placeholder="e.g. Ejisu Maize Field, North Plot"
                style={{ fontWeight: 400 }}
              />
            </Field>
          </div>
        )}
      </Panel>

      <NavButtons
        next={onNext}
        nextLabel={onFarmName ? 'Save farm & continue →' : t('chooseMyCrops')}
        disabled={!location || (!!onFarmName && !farmName?.trim())}
      />
    </>
  );
}
