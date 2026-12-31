import {useCropName,useT} from '../i18n';
import {ArrowLeft,ArrowRight,Check,CloudRain,Leaf,Sprout,Sun,Target} from 'lucide-react';
import {useId,useState,type ReactNode} from 'react';
import type {CatalogCrop,FarmProfile,SavedProfile,CropRef} from '../types';
import {StepLabel} from '../components/SetupHeader';
import {Button,Field,FieldError,Status} from '../components/UI';
import {goToFirstProblem} from '../validation';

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
  busy: boolean;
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
  busy,
  onFinalize,
  onBack,
  onSaveNow,
  error
}: Props) {
  const t = useT();
  const cn = useCropName();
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

  // Shown after a press on Continue, and gone as soon as the question is answered.
  const [tried, setTried] = useState([false, false]);
  const need = (missing: boolean, words: string) => (tried[current] && missing ? t(words) : undefined);

  const prioritiesReady = !!profile.goal && !!profile.fallowPreference;

  async function next() {
    if (current === 0 ? !fieldReady : !prioritiesReady) {
      setTried(tried.map((was, i) => was || i === current));
      goToFirstProblem();
      return;
    }
    if (current === 0) {
      if (fieldReady) {
        setScreen(1);
        window.scrollTo(0, 0);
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
        <button onClick={() => (current === 0 ? onBack() : setScreen(0))} aria-label={t('back')}>
          <ArrowLeft size={20} />
        </button>
        <div>
          <StepLabel step={4} />
          <strong>{t('profileTitle')}</strong>
        </div>
        <button onClick={() => void onSaveNow()} className="plan-save">
          {t('saveDraft')}
        </button>
      </header>

      <div className="plan-progress" role="group" aria-label={t('profileTitle')}>
        {steps.map((step, index) => (
          <button
            key={step.label}
            type="button"
            aria-current={index === current ? 'step' : undefined}
            onClick={() => index <= current && setScreen(index)}
            className={index < current ? 'done' : ''}
          >
            <i>{index < current ? <Check size={14} /> : index + 1}</i>
            <span>{t(step.label)}</span>
          </button>
        ))}
      </div>

      <div className="plan-question">
        <div className="plan-question-art">
          <Icon size={28} />
          <span>{t(data.label)}</span>
        </div>
        <h1>{t(data.title)}</h1>
        <p>{t(data.copy)}</p>

        {current === 0 && (
          <div className="plan-options">
            <Question title={t('Was a crop grown here recently?')} problem={need(!profile.lastCropState, 'Choose yes or no.')}>
              <Choice
                selected={profile.lastCropState === 'crop'}
                icon={<Leaf size={22} />}
                title={t('Yes, a crop was here')}
                copy={t('Tell us the latest crop grown on this land.')}
                onClick={() => update({ lastCropState: 'crop' })}
              />
              <Choice
                selected={profile.lastCropState === 'none'}
                icon={<Sun size={22} />}
                title={t('No, this is a new or resting field')}
                copy={t('Nothing was planted here in the last year or more.')}
                onClick={() => update({ lastCropState: 'none', history: [] })}
              />
              {profile.lastCropState === 'crop' && (
                <div className="plan-detail grid-two">
                  <Field label={t('Most recent crop')} error={need(!profile.history[0]?.crop, 'Choose the crop that was here.')}>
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
                      <option value="">{t('Choose a crop')}</option>
                      {catalog.map(item => (
                        <option key={item.id} value={item.id}>
                          {cn(item.id, item.name)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('When was it harvested?')}>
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
                          {t(label)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
            </Question>

            <Question title={t('Is anything growing there now?')} problem={need(!profile.currentState, 'Choose yes or no.')}>
              <Choice
                selected={profile.currentState === 'growing'}
                icon={<Sprout size={22} />}
                title={t('Yes, a crop is growing')}
                copy={t('We will plan around it so you can harvest first.')}
                onClick={() => update({ currentState: 'growing' })}
              />
              <Choice
                selected={profile.currentState === 'empty'}
                icon={<Sun size={22} />}
                title={t('No, the field is ready')}
                copy={t('Nothing is growing right now.')}
                onClick={() => update({ currentState: 'empty', currentCrop: null })}
              />
              {profile.currentState === 'growing' && (
                <div className="plan-detail grid-two">
                  <Field label={t('Crop growing now')} error={need(!profile.currentCrop?.crop, 'Choose the crop that is growing now.')}>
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
                      <option value="">{t('Choose a crop')}</option>
                      {catalog.map(item => (
                        <option key={item.id} value={item.id}>
                          {cn(item.id, item.name)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('When will you harvest it?')} error={need(!!profile.currentCrop?.crop && !profile.currentCrop.expectedHarvestMonth, 'Choose the month you expect to harvest.')}>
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
                      <option value="">{t('Choose a month')}</option>
                      {HARVEST_MONTHS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
            </Question>
          </div>
        )}

        {current === 1 && (
          <div className="plan-options">
            <Question title={t('What is most important this season?')} problem={need(!profile.goal, 'Choose what matters most to you.')}>
              <Choice
                selected={profile.goal === 'income'}
                icon={<Target size={22} />}
                title={t('Earn more income')}
                copy={t('Put crops that sell well first.')}
                onClick={() => update({ goal: 'income' })}
              />
              <Choice
                selected={profile.goal === 'household'}
                icon={<Leaf size={22} />}
                title={t('Feed my household')}
                copy={t('Put food crops for home first.')}
                onClick={() => update({ goal: 'household' })}
              />
              <Choice
                selected={profile.goal === 'soil'}
                icon={<Sprout size={22} />}
                title={t('Build healthier soil')}
                copy={t('Put crops that feed the soil first.')}
                onClick={() => update({ goal: 'soil' })}
              />
              <Choice
                selected={profile.goal === 'balanced'}
                icon={<Sun size={22} />}
                title={t('Balance my priorities')}
                copy={t('A bit of income, food and soil care.')}
                onClick={() => update({ goal: 'balanced' })}
              />
            </Question>

            <Question title={t('Can the land rest between crops?')} problem={need(!profile.fallowPreference, 'Choose what suits your land.')}>
              <Choice
                selected={profile.fallowPreference === 'short_cover_crop'}
                icon={<Sprout size={22} />}
                title={t('Use a short cover crop')}
                copy={t('Keep the soil protected and fed between main seasons.')}
                onClick={() => update({ fallowPreference: 'short_cover_crop' })}
              />
              <Choice
                selected={profile.fallowPreference === 'full_season'}
                icon={<Sun size={22} />}
                title={t('Rest for a full season')}
                copy={t('Leave the land to recover fully before next planting.')}
                onClick={() => update({ fallowPreference: 'full_season' })}
              />
              <Choice
                selected={profile.fallowPreference === 'no_fallow'}
                icon={<CloudRain size={22} />}
                title={t('Keep farming')}
                copy={t('Plant in every rainy season.')}
                onClick={() => update({ fallowPreference: 'no_fallow' })}
              />
            </Question>

            <details className="farmer-optional">
              <summary>{t('Improve this plan (optional)')}</summary>
              <div className="grid-two" style={{ marginTop: '12px' }}>
                <Field label={t('Soil type')}>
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
                    <option value="">{t('Not sure')}</option>
                    <option value="sandy">{t('Sandy')}</option>
                    <option value="loam">{t('Loamy')}</option>
                    <option value="clay">{t('Clay')}</option>
                  </select>
                </Field>
                <Field label={t('Water access')}>
                  <select
                    value={profile.water || ''}
                    onChange={e =>
                      update({
                        water: (e.target.value || null) as FarmProfile['water'],
                        irrigationMonths: e.target.value === 'rain_only' ? [] : null
                      })
                    }
                  >
                    <option value="">{t('Not sure')}</option>
                    <option value="rain_only">{t('Rain-fed only')}</option>
                    <option value="some_irrigation">{t('Some irrigation')}</option>
                    <option value="full_irrigation">{t('Regular irrigation')}</option>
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
          <ArrowLeft size={18} /> {t('back')}
        </Button>
        <Button disabled={busy} onClick={next}>
          {t(busy ? 'Making your plan…' : current === 1 ? 'Create my plan' : 'continue')} <ArrowRight size={18} />
        </Button>
      </div>

      <p className="plan-autosave" role="status">
        <Check size={15} aria-hidden="true" /> {t(saveState)}.
      </p>
    </section>
  );
}

function Question({title, problem, children}: {title: string; problem?: string; children: ReactNode}) {
  const id = useId();
  return (
    <div
      className={`question-group ${problem ? 'has-problem' : ''}`}
      role="group"
      aria-labelledby={id}
      aria-describedby={problem ? `${id}-error` : undefined}
      data-problem={problem ? '' : undefined}
      tabIndex={-1}
    >
      <h2 id={id}>{title}</h2>
      {problem && <FieldError id={`${id}-error`}>{problem}</FieldError>}
      {children}
    </div>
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
