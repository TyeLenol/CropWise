import {useT} from '../i18n';
import {useState} from 'react';
import {MapPin,Plus,ChevronRight,Layers,Compass,ArrowRight,Trash2} from 'lucide-react';
import type {MappedFarm} from './FarmMapPage';
import {Button} from '../components/UI';
import {ConfirmModal} from '../components/ConfirmModal';

export function FarmListPage({
  farms,
  activeFarmId,
  onSelectFarm,
  onAddFarm,
  onOpenMap,
  onLocationSetup,
  onDeleteFarm
}: {
  farms: MappedFarm[];
  activeFarmId?: string | null;
  onSelectFarm: (farm: MappedFarm) => void;
  onAddFarm: () => void;
  onOpenMap: () => void;
  onLocationSetup: () => void;
  onDeleteFarm?: (farmId: string) => Promise<void>;
}) {
  const t = useT();
  const [farmToDelete, setFarmToDelete] = useState<MappedFarm | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleConfirmDelete() {
    if (!farmToDelete || !onDeleteFarm) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDeleteFarm(farmToDelete.id);
      setFarmToDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete farm.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="farm-list-page">
      <div className="page-title farm-list-header">
        <div>
          <h1>{t('myFarms')}</h1>
          <p>{t('myFarmsDesc')}</p>
        </div>
        <Button onClick={onAddFarm}>
          <Plus size={18} /> {t('addNewFarm')}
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
              >
                {/* One real button for opening the farm; the delete button sits beside it
                    (a button inside a role="button" card was a nested-interactive error). */}
                <button
                  type="button"
                  className="farm-tile-open"
                  onClick={() => onSelectFarm(f)}
                  aria-current={isActive ? 'true' : undefined}
                >
                <span className="farm-tile-icon-box">
                  <MapPin size={22} className={isActive ? 'icon-active' : ''} />
                </span>

                <span className="farm-tile-info">
                  <span className="farm-tile-title-row">
                    <strong>{f.name}</strong>
                    {isActive && <span className="active-farm-badge">{t('activeBadge')}</span>}
                  </span>
                  <span className="farm-tile-coords">
                    {f.hasBoundary
                      ? `${f.areaHectares?.toFixed(2)} hectares · ${t('boundaryDrawn')}`
                      : `${t('locationPinSaved')}`}
                  </span>
                  <small className="farm-tile-location">
                    {f.latitude.toFixed(4)}, {f.longitude.toFixed(4)}
                  </small>
                </span>

                <span className="farm-tile-arrow" aria-hidden="true">
                  <ChevronRight size={20} />
                </span>
                </button>

                <button
                  type="button"
                  className="farm-delete-btn"
                  title={`Delete ${f.name}`}
                  aria-label={`Delete ${f.name}`}
                  aria-haspopup="dialog"
                  onClick={e => {
                    e.stopPropagation();
                    setFarmToDelete(f);
                  }}
                  style={{
                    background: 'transparent',
                    border: 0,
                    padding: '8px',
                    color: '#5f6b63',
                    cursor: 'pointer',
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 4
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </article>
            );
          })}
          <button type="button" className="farm-add-tile" onClick={onOpenMap}>
            <Layers size={20} aria-hidden="true" />
            <span><strong>Satellite boundary map</strong><small>See and measure all your fields</small></span>
          </button>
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

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={!!farmToDelete}
        title={`Delete ${farmToDelete?.name}?`}
        message={
          <>
            <p style={{ margin: 0 }}>
              Are you sure you want to delete <strong>{farmToDelete?.name}</strong>?
            </p>
            <p style={{ margin: '8px 0 0', color: 'var(--ink-soft)', fontSize: '0.88rem' }}>
              All field boundaries, soil records, and saved planting plans for this farm will be permanently deleted.
            </p>
            {deleteError && (
              <p style={{ color: 'var(--danger)', marginTop: 8, fontSize: '0.88rem' }}>
                {deleteError}
              </p>
            )}
          </>
        }
        confirmLabel={t('deleteFarm') || 'Delete farm'}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setFarmToDelete(null)}
      />

      {farms.length === 0 && (
        <div style={{ marginTop: 24 }}>
          <button type="button" className="quiet-action" onClick={onOpenMap} style={{ fontSize: '0.88rem' }}>
            <Layers size={16} /> Open the satellite boundary map
          </button>
        </div>
      )}
    </div>
  );
}
