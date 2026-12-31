import {useT} from '../i18n';
import {ArrowLeft,ArrowRight,Check,CloudRain,Leaf,MapPin,Sprout,Sun,Target} from 'lucide-react';
import type {ReactNode} from 'react';
import type {CatalogCrop,FarmProfile,SavedProfile,CropRef} from '../types';
import {Button,Field,Status} from '../components/UI';

const HARVESTS: [string, string][] = [
  ['this_season', 'This season'],
  ['last_season', 'Last season'],
  ['2_seasons_ago', 'Two seasons ago'],
  ['over_a_year_ago', 'Over a year ago']
];

/** The next twelve months in order, so the nearest harvest comes first. */
const HARVEST_MONTHS: [number, string][] = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() + i, 1);
  return [d.getMonth() + 1, d.toLocaleDateString('en-GH', { month: 'long', year: 'numeric' })];
});

type Props = {
  saved: SavedProfile;
  profile: FarmProfile;
  onChange: (p: FarmProfile) => void;
  catalog: CatalogCrop[];
  screen: number;
  setScreen: (n: number) => void;
  saveState: string;
  onFinalize: (answers?: FarmProfile) => Promise<void>;
  onBack: () => void;
  onSaveNow: () => Promise<void>;
  error: string;
};

export function FarmPage({
  saved,
  profile,
  onChange,
  catalog,
  screen,
  setScreen,
  saveState,
  onFinalize,
  onBack,
  onSaveNow,
  error
}: Props) {
  const t = useT();
  const current = Math.max(0, Math.min(1, screen));
  const update = (patch: Partial<FarmProfile>) => onChange({ ...profile, ...patch });
  const crop = (id: string): CropRef => ({ crop: id, isOther: !catalog.some(c => c.id === id) });

  const steps = [
    { label: 'Your field', title: 'What is happening in this field?', copy: 'A recent or current crop affects what can be planted next.', icon: Sprout },
    { label: 'Your plan', title: 'What matters this season?', copy: 'We use these choices to balance your crop plan.', icon: Target }
  ];
  const data = steps[current];
  const Icon = data.icon;

  const fieldReady =
    !!profile.lastCropState &&
    !!profile.currentState &&
    !(profile.lastCropState === 'crop' && !profile.history[0]?.crop) &&
    !(profile.currentState === 'growing' && !(profile.currentCrop?.crop && profile.currentCrop.expectedHarvestMonth));

  const prioritiesReady = !!profile.goal && !!profile.fallowPreference;

  async function next() {
    if (current === 0) {
      if (fieldReady) {
        setScreen(1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (prioritiesReady) {
      // Auto-populate season if missing
      const patch: Partial<FarmProfile> = {};
      if (profile.startSeasonId === null && saved?.context?.seasons?.length) {
        patch.startSeasonId = saved.context.seasons[0].id;
      }
      if (!profile.horizonYears) {
        patch.horizonYears = 3;
      }
      if (Object.keys(patch).length > 0) {
        onChange({ ...profile, ...patch });
      }
      await onFinalize({ ...profile, ...patch });
    }
  }

  return (
    <section className="plan-flow">
      <header className="plan-flow-header">
        <button onClick={() => (current === 0 ? onBack() : setScreen(0))} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div>
          <span>FARM DETAILS</span>
          <strong>Step {current + 1} of 2</strong>
        </div>
        <button onClick={() => void onSaveNow()} className="plan-save">
          {t('saveDraft') || 'Save'}
        </button>
      </header>

      <div className="plan-progress" role="group" aria-label={`Step ${current + 1} of 2`}>
        {steps.map((step, index) => (
          <button
            key={step.label}
            type="button"
            aria-current={index === current ? 'step' : undefined}
            onClick={() => index <= current && setScreen(index)}
            className={index < current ? 'done' : ''}
          >
            <i>{index < current ? <Check size={14} /> : index + 1}</i>
            <span>{step.label}</span>
          </button>
        ))}
      </div>

      <div className="plan-question">
        <div className="plan-question-art">
          <Icon size={28} />
          <span>{data.label.toUpperCase()}</span>
        </div>
        <span className="eco-overline">A PLAN THAT FITS YOUR FIELD</span>
        <h1>{data.title}</h1>
        <p>{data.copy}</p>

        {current === 0 && (
          <div className="plan-options">
            <div className="question-group">
              <h2>Was a crop grown here recently?</h2>
              <Choice
                selected={profile.lastCropState === 'crop'}
                icon={<Leaf size={22} />}
                title="Yes, a crop was here"
                copy="Tell us the latest crop grown on this land."
                onClick={() => update({ lastCropState: 'crop' })}
              />
              <Choice
                selected={profile.lastCropState === 'none'}
                icon={<Sun size={22} />}
                title="No, this is a new or resting field"
                copy="Start with a clean field history."
                onClick={() => update({ lastCropState: 'none', history: [] })}
              />
              {profile.lastCropState === 'crop' && (
                <div className="plan-detail grid-two">
                  <Field label="Most recent crop">
                    <select
                      value={profile.history[0]?.crop || ''}
                      onChange={e =>
                        update({
                          history: e.target.value
                            ? [{ ...crop(e.target.value), harvested: profile.history[0]?.harvested || 'last_season' }]
                            : []
                        })
                      }
                    >
                      <option value="">Choose a crop</option>
                      {catalog.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="When was it harvested?">
                    <select
                      value={profile.history[0]?.harvested || 'last_season'}
                      onChange={e =>
                        update({
                          history: profile.history[0] ? [{ ...profile.history[0], harvested: e.target.value }] : []
                        })
                      }
                    >
                      {HARVESTS.map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
            </div>

            <div className="question-group">
              <h2>Is anything growing there now?</h2>
              <Choice
                selected={profile.currentState === 'growing'}
                icon={<Sprout size={22} />}
                title="Yes, a crop is growing"
                copy="We will plan around it so you can harvest first."
                onClick={() => update({ currentState: 'growing' })}
              />
              <Choice
                selected={profile.currentState === 'empty'}
                icon={<Sun size={22} />}
                title="No, the field is ready"
                copy="Nothing is growing right now."
                onClick={() => update({ currentState: 'empty', currentCrop: null })}
              />
              {profile.currentState === 'growing' && (
                <div className="plan-detail grid-two">
                  <Field label="Crop growing now">
                    <select
                      value={profile.currentCrop?.crop || ''}
                      onChange={e =>
                        update({
                          currentCrop: e.target.value
                            ? {
                                ...crop(e.target.value),
                                expectedHarvestMonth: profile.currentCrop?.expectedHarvestMonth
                              }
                            : null
                        })
                      }
                    >
                      <option value="">Choose a crop</option>
                      {catalog.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="When will you harvest it?">
                    <select
                      disabled={!profile.currentCrop?.crop}
                      value={profile.currentCrop?.expectedHarvestMonth || ''}
                      onChange={e =>
                        profile.currentCrop &&
                        update({
                          currentCrop: { ...profile.currentCrop, expectedHarvestMonth: Number(e.target.value) || undefined }
                        })
                      }
                    >
                      <option value="">Choose a month</option>
                      {HARVEST_MONTHS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
            </div>
          </div>
        )}

        {current === 1 && (
          <div className="plan-options">
            <div className="question-group">
              <h2>What is most important this season?</h2>
              <Choice
                selected={profile.goal === 'income'}
                icon={<Target size={22} />}
                title="Earn more income"
                copy="Prioritise high-value market crop options."
                onClick={() => update({ goal: 'income' })}
              />
              <Choice
                selected={profile.goal === 'household'}
                icon={<Leaf size={22} />}
                title="Feed my household"
                copy="Prioritise nutritious food security for home."
                onClick={() => update({ goal: 'household' })}
              />
              <Choice
                selected={profile.goal === 'soil'}
                icon={<Sprout size={22} />}
                title="Build healthier soil"
                copy="Prioritise soil nitrogen recovery and vitality."
                onClick={() => update({ goal: 'soil' })}
              />
              <Choice
                selected={profile.goal === 'balanced'}
                icon={<Sun size={22} />}
                title="Balance my priorities"
                copy="Find a practical middle ground for income and soil."
                onClick={() => update({ goal: 'balanced' })}
              />
            </div>

            <div className="question-group">
              <h2>Can the land rest between crops?</h2>
              <Choice
                selected={profile.fallowPreference === 'short_cover_crop'}
                icon={<Sprout size={22} />}
                title="Use a short cover crop"
                copy="Keep the soil protected and fed between main seasons."
                onClick={() => update({ fallowPreference: 'short_cover_crop' })}
              />
              <Choice
                selected={profile.fallowPreference === 'full_season'}
                icon={<Sun size={22} />}
                title="Rest for a full season"
                copy="Leave the land to recover fully before next planting."
                onClick={() => update({ fallowPreference: 'full_season' })}
              />
              <Choice
                selected={profile.fallowPreference === 'no_fallow'}
                icon={<CloudRain size={22} />}
                title="Keep farming"
                copy="Plant continuously each available rainy season."
                onClick={() => update({ fallowPreference: 'no_fallow' })}
              />
            </div>

            <details className="farmer-optional">
              <summary>Improve this plan (optional)</summary>
              <div className="grid-two" style={{ marginTop: '12px' }}>
                <Field label="Soil type">
                  <select
                    value={profile.soil.type || ''}
                    onChange={e =>
                      update({
                        soil: {
                          ...profile.soil,
                          type: (e.target.value || null) as FarmProfile['soil']['type']
                        }
                      })
                    }
                  >
                    <option value="">Not sure (standard loam)</option>
                    <option value="sandy">Sandy</option>
                    <option value="loam">Loamy</option>
                    <option value="clay">Clay</option>
                  </select>
                </Field>
                <Field label="Water access">
                  <select
                    value={profile.water || ''}
                    onChange={e =>
                      update({
                        water: (e.target.value || null) as FarmProfile['water'],
                        irrigationMonths: e.target.value === 'rain_only' ? [] : null
                      })
                    }
                  >
                    <option value="">Not sure</option>
                    <option value="rain_only">Rain-fed only</option>
                    <option value="some_irrigation">Some irrigation</option>
                    <option value="full_irrigation">Regular irrigation</option>
                  </select>
                </Field>
              </div>
            </details>
          </div>
        )}
      </div>

      {error && <Status type="error">{error}</Status>}

      <div className="form-actions" style={{ marginTop: '24px' }}>
        <Button kind="outline" onClick={() => (current === 0 ? onBack() : setScreen(0))}>
          <ArrowLeft size={18} /> {t('back') || 'Back'}
        </Button>
        <Button disabled={current === 0 ? !fieldReady : !prioritiesReady} onClick={next}>
          {current === 1 ? 'Create my plan' : 'Continue'} <ArrowRight size={18} />
        </Button>
      </div>

      <p className="plan-autosave">
        <MapPin size={15} /> {saveState}. Your plan stays private to this device.
      </p>
    </section>
  );
}

function Choice({
  selected,
  icon,
  title,
  copy,
  onClick
}: {
  selected: boolean;
  icon: ReactNode;
  title: string;
  copy: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`plan-choice ${selected ? 'selected' : ''}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span>{icon}</span>
      <div>
        <strong>{title}</strong>
        <small>{copy}</small>
      </div>
    </button>
  );
}
