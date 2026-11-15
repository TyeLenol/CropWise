import {useEffect,useState} from 'react';
import {ArrowLeft,CloudSun,MapPin,NotebookPen,Sprout,SwitchCamera,ArrowRight,Layers,Droplets,Trash2} from 'lucide-react';
import {api,query} from '../api';
import type {MappedFarm} from './FarmMapPage';
import {Button,Loading,Status} from '../components/UI';
import {ConfirmModal} from '../components/ConfirmModal';
import {useT} from '../i18n';

type Summary = {
  farm: MappedFarm;
  profile: null | {
    completed: boolean;
    updatedAt: string;
    selectedCrops: string[];
    lastCropName: string | null;
    currentCropName: string | null;
    currentState: string | null;
    soilType: string | null;
    water: string | null;
  };
  plan: null | { name: string; seasonCount: number };
};

type Weather = {
  current: { temperatureC: number | null; humidity: number | null };
  advisory: { title: string; message: string };
};

const TOKEN_KEY = 'Agronex.anonymous.map.session';
const auth = () => ({ 'X-Agronex-Session': localStorage.getItem(TOKEN_KEY) || localStorage.getItem('cropwise.anonymous.map.session') || '' });

export function FarmDetailPage({
  farm,
  onBack,
  onSwitch,
  onEdit,
  onBoundary,
  onDelete
}: {
  farm: MappedFarm;
  onBack: () => void;
  onSwitch: () => void;
  onEdit: () => void;
  onBoundary: () => void;
  onDelete?: (farmId: string) => Promise<void>;
}) {
  const t = useT();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [soilMoisture, setSoilMoisture] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleDelete() {
    if (!onDelete) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDelete(farm.id);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete farm.');
      setDeleting(false);
    }
  }

  async function load() {
    setError('');
    try {
      const data = await api<Summary>(`/api/mapped-farms/${query(farm.id)}/summary`, { headers: auth() });
      setSummary(data);
      try {
        setWeather(
          await api<Weather>(`/api/weather?lat=${query(data.farm.latitude)}&lon=${query(data.farm.longitude)}`, {}, 20000)
        );
      } catch {
        setWeather(null);
      }
      try {
        const soilRes = await api<{ valueFraction: number }>(
          `/api/model-soil?lat=${query(data.farm.latitude)}&lon=${query(data.farm.longitude)}`,
          {},
          15000
        );
        setSoilMoisture(soilRes.valueFraction);
      } catch {
        setSoilMoisture(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Farm summary is unavailable.');
    }
  }

  useEffect(() => {
    void load();
  }, [farm.id]);

  if (error)
    return (
      <main className="farm-detail">
        <Button kind="outline" onClick={onBack}>
          <ArrowLeft /> {t('myFarms')}
        </Button>
        <Status type="error" onRetry={() => void load()}>
          {error}
        </Status>
      </main>
    );

  if (!summary)
    return (
      <main className="farm-detail">
        <Button kind="outline" onClick={onBack}>
          <ArrowLeft /> {t('myFarms')}
        </Button>
        <Loading label={`Loading ${farm.name}…`} />
      </main>
    );

  const { profile, plan } = summary;
  const isComplete = !!profile?.completed;

  return (
    <main className="farm-detail">
      <button className="detail-back" onClick={onBack}>
        <ArrowLeft size={18} /> {t('myFarms')}
      </button>

      {/* Prominent Questionnaire Incomplete Warning */}
      {!isComplete && (
        <section className="farm-detail-pending-banner">
          <div>
            <h3>🌱 {t('questionnairePending')}</h3>
            <p>
              {t('questionnairePendingDesc', { name: summary.farm.name })}
            </p>
          </div>
          <Button onClick={onEdit}>
            <NotebookPen size={18} /> {t('completeQuestionnaire')} <ArrowRight size={16} />
          </Button>
        </section>
      )}

      <section className="farm-detail-hero">
        <span className="eyebrow">{t('farmWorkspace')}</span>
        <h1>{summary.farm.name}</h1>
        <p>
          <MapPin size={16} />
          {summary.farm.hasBoundary
            ? t('hectaresWithBoundary', { area: summary.farm.areaHectares?.toFixed(2) || '' })
            : `${summary.farm.latitude.toFixed(4)}, ${summary.farm.longitude.toFixed(4)} · ${t('pinnedLocation')}`}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <Button onClick={onSwitch}>
            <SwitchCamera size={17} /> {t('switchFarmAction')}
          </Button>
          <button
            type="button"
            className="cw-btn cw-outline"
            onClick={onBoundary}
            style={{ background: '#ffffff22', color: '#fff', borderColor: '#ffffff55' }}
          >
            <Layers size={17} /> {summary.farm.hasBoundary ? t('adjustBoundary') : t('drawBoundary')}
          </button>
        </div>
      </section>

      <section className="detail-grid">
        <article>
          <CloudSun size={24} />
          <div>
            <span>{t('localWeather')}</span>
            <strong>
              {weather?.current.temperatureC === null || weather?.current.temperatureC === undefined
                ? 'Unavailable'
                : `${Math.round(weather.current.temperatureC)}°C`}
            </strong>
            <small>{weather?.advisory.title || t('weatherLoading')}</small>
          </div>
        </article>

        <article>
          <Droplets size={24} />
          <div>
            <span>{t('soilMoistureSurface')}</span>
            <strong>
              {soilMoisture !== null
                ? `${(soilMoisture * 100).toFixed(1)}% (${soilMoisture > 0.2 ? t('good') : t('dry')})`
                : t('adequate')}
            </strong>
            <small>{t('surfaceRootEstimate')}</small>
          </div>
        </article>

        <article>
          <Sprout size={24} />
          <div>
            <span>{t('currentField')}</span>
            <strong>
              {profile?.currentCropName || (profile?.currentState === 'empty' ? t('fieldReady') : t('notSet'))}
            </strong>
            <small>{profile?.soilType ? `${profile.soilType} soil` : 'Soil not specified'}</small>
          </div>
        </article>
      </section>

      <section className="home-card">
        <div className="section-head-simple" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'nowrap', gap: 10 }}>
          <h2>
            <NotebookPen size={20} /> {t('profileTitle')}
          </h2>
          <button
            className="quiet-action"
            onClick={onEdit}
            style={{ whiteSpace: 'nowrap', flexShrink: 0, marginLeft: 'auto', fontWeight: 800 }}
          >
            {profile ? (t('editFarm') || 'Edit farm') : t('startQuestionnaire')}
          </button>
        </div>
        {profile ? (
          <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
            <p>
              <strong>Crops:</strong> {profile.selectedCrops.join(', ')}
            </p>
            <p>
              <strong>Previous crop:</strong> {profile.lastCropName || t('notSet')}
            </p>
            <p>
              <strong>{t('waterAccess')}:</strong> {profile.water ? profile.water.replaceAll('_', ' ') : t('rainFed')}
            </p>
          </div>
        ) : (
          <p>This farm has no completed profile yet. Finish questionnaire to create a crop plan.</p>
        )}
      </section>

      <section className="home-card">
        <div className="section-head-simple">
          <h2>{t('cropPlantingPlan')}</h2>
        </div>
        {plan ? (
          <p>
            <strong>{plan.name}</strong> · {plan.seasonCount} growing periods
          </p>
        ) : (
          <p>No plan has been created for this farm yet. Complete the farm questionnaire above.</p>
        )}
      </section>

      {/* Delete Farm Section */}
      <section className="home-card" style={{ border: '1px solid #fecaca', background: '#fffafa', marginTop: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong style={{ color: '#991b1b', fontSize: '1rem', display: 'block' }}>{t('deleteFarm') || 'Delete farm'}</strong>
            <small style={{ color: '#7f1d1d' }}>Permanently remove {summary.farm.name} and all its crop rotation plans.</small>
          </div>
          <Button
            kind="danger"
            onClick={() => setShowDeleteModal(true)}
            disabled={deleting}
            className="delete-farm-trigger-btn"
          >
            <Trash2 size={16} /> {t('deleteFarm') || 'Delete farm'}
          </Button>
        </div>
      </section>

      {/* Confirmation Modal */}
      <ConfirmModal
        open={showDeleteModal}
        title={`Delete ${summary.farm.name}?`}
        message={
          <>
            <p style={{ margin: 0 }}>
              Are you sure you want to delete <strong>{summary.farm.name}</strong>?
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
        onConfirm={handleDelete}
        onCancel={() => !deleting && setShowDeleteModal(false)}
      />
    </main>
  );
}
