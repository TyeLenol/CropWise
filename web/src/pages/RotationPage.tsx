import {CropPhoto} from '../components/CropPhoto';
import {useCropName,useT} from '../i18n';
import {RotationFinance} from '../components/RotationFinance';
import {useState} from 'react';
import {CalendarDays,Download,Leaf,ChevronDown,CheckCircle2,ArrowLeft,Home} from 'lucide-react';
import type {RotationReport,RotationOption,RotationItem,FarmProfile,SavedProfile,CatalogCrop,Climate} from '../types';
import {aboutTime,plainWindow} from '../farmerWords';
import {SeasonRibbon} from '../components/SeasonRibbon';
import {Panel,Button,Loading,Status} from '../components/UI';
import {StepLabel} from '../components/SetupHeader';
import {ApiError,post} from '../api';
import {chosenOption,withPlanOnServer} from '../plan';
import {storeSavedRotation} from '../storage';

const FIT_WORDS: Record<string, string> = {
  Excellent: 'It grows very well in this season here.',
  Good: 'It grows well in this season here.',
  Marginal: 'It can grow here this season, but it may struggle.',
  Poor: 'This season is hard for it here.',
};

/** Farmer-facing reasons, built from the screening record without showing scores or thresholds. */
function whyLines(s: RotationItem, prev: RotationItem | null, cn: (id: string, name: string) => string, t: (k: string, v?: Record<string, string>) => string): string[] {
  const lines: string[] = [];
  const ev = s.evidence;
  if (!ev) return lines;
  if (ev.suitability && FIT_WORDS[ev.suitability]) lines.push(t(FIT_WORDS[ev.suitability]));
  const fit = ev.fit;
  if (fit) {
    lines.push(t(
      fit.rain === 'within' ? 'It gets the right amount of rain in this season.'
      : fit.rain === 'below' ? 'Rain in this season can be on the low side for it.'
      : 'This season can be wetter than it likes, so a well-drained spot helps.'
    ));
    if (fit.temperature !== 'within') {
      lines.push(t(fit.temperature === 'below' ? 'It can be a little cool for it at this time of year.' : 'It can be a little hot for it at this time of year.'));
    }
    lines.push(t(fit.fits_season ? 'It is ready to harvest before the rains end.' : 'It needs longer than this rainy season, so the end of its growth may be dry.'));
    if (fit.soil === 'mismatch') lines.push(t('Your soil type is not the one it likes best.'));
  }
  if (prev && prev.family && s.family && prev.family !== s.family) {
    const previous = prev.crop ? cn(prev.crop, prev.cropName) : prev.cropName;
    lines.push(t('It is a different kind of crop from {{previous}}, so pests and diseases left in the soil have less to feed on.', { previous }));
  }
  if (s.nitrogenRole === 'fixer') lines.push(t('It feeds the soil with nitrogen for the next crop.'));
  return lines;
}

export function RotationPage({
  report,
  profile,
  loading,
  error,
  onBack,
  onGenerate,
  onUpdate,
  sessionId,
  catalog,
  saved,
  onChoose,
  climate
}: {
  report: RotationReport | null;
  profile: FarmProfile | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onGenerate: () => void;
  onUpdate: (r: RotationReport) => void;
  sessionId: string;
  catalog: CatalogCrop[];
  saved: SavedProfile | null;
  onChoose: (optionId: string) => void;
  climate: Climate | null;
}) {
  const [picked, setPicked] = useState('');
  const [comparing, setComparing] = useState(false);
  const isSavedPlan = !!report?.chosenOptionId && !comparing;
  const [swapError, setSwapError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moreSeasons, setMoreSeasons] = useState(false);
  const [moreFinance, setMoreFinance] = useState(false);
  const t = useT();
  const cn = useCropName();

  const current = report?.options.find(o => o.id === picked) || chosenOption(report);

  async function swap(option: RotationOption, index: number, action: string) {
    if (!report) return;
    setSwapError('');
    setBusy(true);
    try {
      const actions = option.seasons.map(s => s.action);
      actions[index] = action;
      const result = await withPlanOnServer(saved, report, () =>
        post<{ valid: boolean; errors: string[]; option?: RotationOption }>('/api/rotation/swap', {
          sessionId,
          optionId: option.id,
          actions
        })
      );
      if (!result.valid) {
        setSwapError(result.errors.join(' '));
        return;
      }
      if (result.option) {
        const updated = {
          ...report,
          options: report.options.map(o => (o.id === option.id ? result.option! : o))
        };
        storeSavedRotation(sessionId, updated);
        onUpdate(updated);
      }
    } catch (err) {
      setSwapError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function savePlanAndGoHome() {
    if (current) onChoose(current.id);
  }

  async function pdf() {
    if (!report || !current) return;
    setBusy(true);
    setSwapError('');
    try {
      const blob = await withPlanOnServer(saved, report, async () => {
        const response = await fetch('/api/rotation/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, optionId: current.id })
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new ApiError(body.detail || 'The PDF could not be made. Please try again.', response.status);
        }
        return response.blob();
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Agronex_Crop_Rotation_Plan.pdf';
      // Where a browser opens the PDF instead of saving it (some phones),
      // open it in a new tab so the plan page, and the way Home, stay put.
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      setSwapError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-title">
        {!isSavedPlan && <StepLabel step={5} />}
        <h1>{isSavedPlan ? t('cropPlantingPlan') : t('planTitle')}</h1>
        <p>
          {isSavedPlan
            ? t('What to plant in each rainy season, made for this farm.')
            : t('planHelp')}
        </p>
      </div>

      {loading && <Loading label={t('Putting your planting options together. This can take up to a minute.')} />}
      {error && <Status type="error" onRetry={onGenerate}>{error}</Status>}

      {report && current && !loading && (
        <>
          {/* Helpful alternative alert card when alternative plans are suggested */}
          {(report.isAlternative) && (
            <Status type="info">
              <strong>{t('We added some crops.')} </strong>
              {report.alternativeNotice ||
                'Your crops could not rotate safely on their own because of crop family gaps and nitrogen balance, so these plans pair them with legumes that restore the soil.'}
            </Status>
          )}

          {/* Strategy selector only shown during initial setup when user is comparing */}
          {!isSavedPlan && (
            <section className="home-card choices-featured">
              <div className="section-head-simple">
                <h2>{t('compareDecide')}</h2>
                <span className="data-pill">{t('yourChoice')}</span>
              </div>
              <p>{t('Press a plan to see it below.')}</p>
              <div className="compare-options">
                {report.options.map(o => (
                  <button
                    className={`compare-option ${o.id === current.id ? 'active' : ''}`}
                    aria-pressed={o.id === current.id}
                    key={o.id}
                    onClick={() => setPicked(o.id)}
                  >
                    <span className="option-heading">
                      <span>{o.id === current.id ? <CheckCircle2 size={17} /> : <Leaf size={17} />}</span>
                      <strong>{o.name}</strong>
                    </span>
                    <small>
                      {o.seasons.slice(0, 4).map(x => x.crop ? cn(x.crop, x.cropName) : x.cropName).join(', ')}
                      {o.seasons.length > 4 ? '…' : ''}
                    </small>
                    <span className="option-metrics">
                      <span>{t('planPeriods', { count: o.seasons.length })}</span>
                      <span>{t('tapStrategy')}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Plan Header Info */}
          <div className="plan-overview">
            <div className="overview-icon">
              <Leaf size={30} />
            </div>
            <div>
              <h2>{current.name}</h2>
              <p>
                {t('{{count}} planting seasons over {{years}} years', { count: current.seasons.length, years: new Set(current.seasons.map(x => x.year)).size })}
              </p>
            </div>
          </div>

          {/* Centered Download PDF button in place of prototype assumption text */}
          <div className="plan-tools">
            {isSavedPlan && report.options.length > 1 && (
              <Button kind="outline" onClick={() => setComparing(true)}>{t('Compare plans again')}</Button>
            )}
            <Button onClick={pdf} disabled={busy}>
              <Download size={18} /> {t('downloadPdf')}
            </Button>
          </div>

          {/* Timeline Details */}
          <Panel>
            <div className="section-header">
              <div className="section-icon">
                <CalendarDays size={24} />
              </div>
              <div>
                <h2>{t('timeline')}</h2>
                <p>{t('timelineHelp')}</p>
              </div>
            </div>
            {climate && climate.seasons.seasons.length > 0 && (
              <SeasonRibbon
                climate={climate}
                title={t('When each crop goes in')}
                bandLabels={Object.fromEntries(
                  current.seasons
                    .filter(x => x.year === current.seasons[0].year)
                    .map(x => [x.seasonId, x.crop ? cn(x.crop, x.cropName) : x.cropName])
                )}
              />
            )}

            <div className="rotation-timeline">
              {current.seasons.slice(0, moreSeasons ? undefined : 3).map((s, i) => (
                <article className="timeline-row" key={`${current.id}-${i}`}>
                  <div className="timeline-marker">
                    <div>{i + 1}</div>
                  </div>
                  <div className="timeline-card">
                    <div className="timeline-head">
                      <CropPhoto id={s.action} className="crop-art small" eager={i === 0}/>
                      <div>
                        <span className="eyebrow">
                          {s.season} · {s.year}
                        </span>
                        <h3>{s.crop ? cn(s.crop, s.cropName) : s.cropName}</h3>
                        <p>
                          {s.monthRange}{s.cycleDays ? ` · ${t('Ready in {{time}}', { time: aboutTime(s.cycleDays) })}` : ''}
                        </p>
                      </div>
                    </div>
                    <p className="reason">{t(s.why)}</p>
                    <div className="timeline-tags">
                      <span>{t('Plant in {{when}}', { when: plainWindow(s.plantingWindow) || s.monthRange })}</span>
                      {s.harvestWindow && <span>{t('Harvest around {{when}}', { when: plainWindow(s.harvestWindow) })}</span>}
                      {s.soilHealthAddition && <span>{t('Added for soil recovery')}</span>}
                    </div>
                    {s.evidence && s.crop && (
                      <details className="why-crop">
                        <summary>{t('Why {{crop}} here?', { crop: cn(s.crop, s.cropName) })}</summary>
                        <ul>
                          {whyLines(s, i > 0 ? current.seasons[i - 1] : null, cn, t).map((line, k) => <li key={k}>{line}</li>)}
                        </ul>
                        <p className="data-source">
                          {t('From NASA rain records for this area and the Agronex crop guide.')}
                          {s.evidence.referenceUrl && <> <a href={s.evidence.referenceUrl} target="_blank" rel="noreferrer">{t('More about growing {{crop}}', { crop: cn(s.crop, s.cropName) })}</a>.</>}
                        </p>
                      </details>
                    )}
                    <details className="expand-details compact">
                      <summary>
                        <span>{t('Tips and crop swap')}</span>
                        <ChevronDown size={16} />
                      </summary>
                      <div className="swap-crop">
                        <p className="muted">
                          {s.spacing && `${t('Spacing')}: ${s.spacing}. `}
                          {s.pests?.length ? `${t('Watch for')}: ${s.pests.join(', ')}. ` : ''}
                          {(s.riskNotes || []).join(' ')}
                        </p>
                        <label className="field-label" htmlFor={`swap-${i}`}>
                          {t('Change crop in this season')}
                        </label>
                        <select
                          id={`swap-${i}`}
                          disabled={busy}
                          value={s.action}
                          onChange={e => swap(current, i, e.target.value)}
                        >
                          <option value={s.action}>{s.crop ? cn(s.crop, s.cropName) : s.cropName}</option>
                          {[
                            ...new Set([
                              ...(profile?.mustGrow || []),
                              ...(current.addedCrops || []),
                              ...(profile?.fallowPreference !== 'no_fallow' ? ['soil_rest'] : [])
                            ])
                          ]
                            .filter(x => x !== s.action)
                            .map(id => (
                              <option key={id} value={id}>
                                {id === 'soil_rest' ? t('Rest the land') : cn(id, catalog.find(c => c.id === id)?.name || id)}
                              </option>
                            ))}
                        </select>
                        <small>{t('We check every change against the crop rotation rules.')}</small>
                      </div>
                    </details>
                  </div>
                </article>
              ))}
            </div>

            {current.seasons.length > 3 && (
              <Button kind="outline" onClick={() => setMoreSeasons(v => !v)}>
                {moreSeasons ? t('firstSteps') : t('viewAllSteps', { count: current.seasons.length })}
              </Button>
            )}
            {swapError && <Status type="error">{swapError}</Status>}
          </Panel>

          <details className="farmer-optional" onToggle={e => setMoreFinance(e.currentTarget.open)}>
            <summary>{t('Market prices and money estimates (optional)')}</summary>
            {moreFinance && <RotationFinance report={report} saved={saved} sessionId={sessionId} />}
          </details>

          {/* Bottom Actions Bar: Back on left, Choose this plan on right, on the same line */}
          <div className="form-actions plan-form-actions">
            {isSavedPlan ? (
              <Button className="plan-back-btn full-width" onClick={onBack}>
                <Home size={18} /> {t('goToHome')}
              </Button>
            ) : (
              <Button kind="outline" className="plan-back-btn" onClick={onBack}>
                <ArrowLeft size={18} /> {t('back')}
              </Button>
            )}
            {!isSavedPlan && (
              <Button
                className="plan-choose-btn"
                onClick={savePlanAndGoHome}
                disabled={busy}
              >
                <CheckCircle2 size={18} /> {t('chooseThisPlan')}
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
