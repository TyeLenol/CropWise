import {useT} from '../i18n';
import {MapPin,Plus,ChevronRight,Layers,Compass,ArrowRight} from 'lucide-react';
import type {MappedFarm} from './FarmMapPage';
import {Button} from '../components/UI';

export function FarmListPage({
  farms,
  activeFarmId,
  onSelectFarm,
  onAddFarm,
  onOpenMap,
  onLocationSetup
}: {
  farms: MappedFarm[];
  activeFarmId?: string | null;
  onSelectFarm: (farm: MappedFarm) => void;
  onAddFarm: () => void;
  onOpenMap: () => void;
  onLocationSetup: () => void;
}) {
  const t = useT();

  return (
    <div className="farm-list-page">
      <div className="page-title farm-list-header">
        <div>
          <span className="eyebrow">YOUR PLOTS</span>
          <h1>My Farms</h1>
          <p>Select any farm to view soil moisture, active crops, and manage boundaries.</p>
        </div>
        <Button onClick={onAddFarm}>
          <Plus size={18} /> Add New Farm
        </Button>
      </div>

      {farms.length > 0 ? (
        <div className="farm-cards-stack">
          {farms.map(f => {
            const isActive = f.id === activeFarmId;
            return (
              <article
                key={f.id}
                className={`farm-summary-card-tile ${isActive ? 'active' : ''}`}
                onClick={() => onSelectFarm(f)}
                role="button"
                tabIndex={0}
                onKeyDown={e => e.key === 'Enter' && onSelectFarm(f)}
              >
                <div className="farm-tile-icon-box">
                  <MapPin size={22} className={isActive ? 'icon-active' : ''} />
                </div>

                <div className="farm-tile-info">
                  <div className="farm-tile-title-row">
                    <strong>{f.name}</strong>
                    {isActive && <span className="active-farm-badge">Active</span>}
                  </div>
                  <span className="farm-tile-coords">
                    {f.hasBoundary
                      ? `${f.areaHectares?.toFixed(2)} hectares · Boundary drawn`
                      : 'Pinned point · Boundary not drawn'}
                  </span>
                  <small className="farm-tile-location">
                    {f.latitude.toFixed(4)}, {f.longitude.toFixed(4)}
                  </small>
                </div>

                <div className="farm-tile-arrow">
                  <ChevronRight size={20} />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="home-card farm-empty-state">
          <div className="eco-icon">
            <Compass size={28} />
          </div>
          <h2>No farms added yet</h2>
          <p>Pin your first farm location or draw your field boundary to get tailored planting plans.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <Button onClick={onLocationSetup}>
              <MapPin size={18} /> Set up my farm <ArrowRight size={16} />
            </Button>
          </div>
        </section>
      )}

      {/* Satellite boundary map direct access button */}
      <div style={{ marginTop: 24, textAlign: 'center' }}>
        <button type="button" className="quiet-action" onClick={onOpenMap} style={{ fontSize: '0.88rem' }}>
          <Layers size={16} /> Open Full Satellite Boundary Map
        </button>
      </div>
    </div>
  );
}
