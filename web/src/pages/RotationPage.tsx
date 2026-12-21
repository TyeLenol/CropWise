import {CropPhoto} from '../components/CropPhoto';
import {useCropName,useT} from '../i18n';
import {RotationFinance} from '../components/RotationFinance';
import {useState} from 'react';
import {CalendarDays,Download,Leaf,ChevronDown,CheckCircle2,ArrowLeft,Home} from 'lucide-react';
import type {RotationReport,RotationOption,RotationItem,FarmProfile,CatalogCrop,Climate} from '../types';
import {aboutTime,plainWindow} from '../farmerWords';
import {SeasonRibbon} from '../components/SeasonRibbon';
import {Panel,Eyebrow,Button,Loading,Status} from '../components/UI';
import {post} from '../api';
import {storeSavedRotation} from '../storage';

const FIT_WORDS: Record<string, string> = {
  Excellent: 'It grows very well in this season here.',
  Good: 'It grows well in this season here.',
  Marginal: 'It can grow here this season, but it may struggle.',
  Poor: 'This season is hard for it here.',
};

/** Farmer-facing reasons, built from the screening record without showing scores or thresholds. */
function whyLines(s: RotationItem, prev: RotationItem | null, cn: (id: string, name: string) => string): string[] {
  const lines: string[] = [];
  const ev = s.evidence;
  if (!ev) return lines;
  if (ev.suitability && FIT_WORDS[ev.suitability]) lines.push(FIT_WORDS[ev.suitability]);
  const fit = ev.fit;
  if (fit) {
    lines.push(
      fit.rain === 'within' ? 'It gets the right amount of rain in this season.'
      : fit.rain === 'below' ? 'Rain in this season can be on the low side for it.'
      : 'This season can be wetter than it likes, so a well-drained spot helps.'
    );
    if (fit.temperature !== 'within') {
      lines.push(fit.temperature === 'below' ? 'It can be a little cool for it at this time of year.' : 'It can be a little hot for it at this time of year.');
    }
    lines.push(fit.fits_season ? 'It is ready to harvest before the rains end.' : 'It needs longer than this rainy season, so the end of its growth may be dry.');
    if (fit.soil === 'mismatch') lines.push('Your soil type is not the one it likes best.');
  }
  if (prev && prev.family && s.family && prev.family !== s.family) {
    const prevName = prev.crop ? cn(prev.crop, prev.cropName) : prev.cropName;
    lines.push(`It is a different kind of crop from ${prevName}, so pests and diseases left in the soil have less to feed on.`);
  }
  if (s.nitrogenRole === 'fixer') lines.push('It feeds the soil with nitrogen for the next crop.');
  return lines;
}

function formatWhy(s: { why: string; action: string; nitrogenRole?: string | null; cropName: string }): string {
  if (s.action === 'soil_rest') {
    return 'Gives the land time to rest, hold moisture, and recover naturally.';
  }
  // If backend already generated a clean short explanation, use it
  if (s.why && !s.why.includes('NASA-informed') && !s.why.includes('Poaceae;') && !s.why.includes('Family gaps')) {
    return s.why;
  }
  if (s.nitrogenRole === 'fixer' || ['cowpea', 'groundnut', 'soybean'].includes(s.action)) {
    return `${s.cropName} fixes nitrogen and restores natural fertility to your soil.`;
  }
  if (['maize', 'rice', 'sorghum', 'millet'].includes(s.action)) {
    return `${s.cropName} thrives in this rainy period to produce staple food and grain.`;
  }
  if (['cassava', 'yam', 'sweet_potato'].includes(s.action)) {
    return `${s.cropName} is a dependable root crop that stores well and feeds the household.`;
  }
  return `${s.cropName} matches the rainfall and temperature of this growing period.`;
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
  onSavePlanAndGoHome,
  isSavedPlan = false,
  climate = null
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
  onSavePlanAndGoHome?: () => void;
  isSavedPlan?: boolean;
  climate?: Climate | null;
}) {
  const [chosen, setChosen] = useState(() =>
    localStorage.getItem('Agronex.chosen.strategy.' + sessionId) ||
    localStorage.getItem('cropwise.chosen.strategy.' + sessionId) ||
    localStorage.getItem('Agronex.chosen.strategy') ||
    ''
  );
  const [swapError, setSwapError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moreSeasons, setMoreSeasons] = useState(false);
  const [moreFinance, setMoreFinance] = useState(false);
  const t = useT();
  const cn = useCropName();

  const current = report?.options.find(o => o.id === chosen) || report?.options[0];

  async function swap(option: RotationOption, index: number, action: string) {
    if (!report) return;
    setSwapError('');
    setBusy(true);
    try {
      const actions = option.seasons.map(s => s.action);
      actions[index] = action;
      const result = await post<{ valid: boolean; errors: string[]; option?: RotationOption }>('/api/rotation/swap', {
        sessionId,
        optionId: option.id,
        actions
      });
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

  function choosePlan(id: string) {
    setChosen(id);
    localStorage.setItem('Agronex.chosen.strategy.' + sessionId, id);
    localStorage.setItem('Agronex.chosen.strategy', id);
  }

  function savePlanAndGoHome() {
    if (current) {
      choosePlan(current.id);
      if (report) storeSavedRotation(sessionId, report);
    }
    if (onSavePlanAndGoHome) onSavePlanAndGoHome();
  }

  async function pdf() {
    if (!current) return;
    setBusy(true);
    setSwapError('');
    try {
      const response = await fetch('/api/rotation/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, optionId: current.id })
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not generate PDF');
      }
      const blob = await response.blob();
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
        <Eyebrow>{isSavedPlan ? 'YOUR FARM PLAN' : 'STEP 05 · YOUR PLANTING PLAN'}</Eyebrow>
        <h1>{isSavedPlan ? t('cropPlantingPlan') : t('planTitle')}</h1>
        <p>
          {isSavedPlan
            ? 'Here is your seasonal planting sequence, tailored to your field and rainfall patterns.'
            : t('planHelp')}
        </p>
      </div>

      {loading && <Loading label="Putting your planting options together…" />}
      {error && <Status type="error" onRetry={onGenerate}>{error}</Status>}

      {report && current && !loading && (
        <>
          {/* Helpful alternative alert card when alternative plans are suggested */}
          {((report as unknown as {isAlternative?: boolean}).isAlternative) && (
            <Status type="info">
              <strong>Suggested alternative plans. </strong>
              {((report as unknown as {alternativeNotice?: string}).alternativeNotice) ||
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
              <p>Pick the rotation strategy that fits your field goals best.</p>
              <div className="compare-options">
                {report.options.map(o => (
                  <button
                    className={`compare-option ${o.id === current.id ? 'active' : ''}`}
                    aria-pressed={o.id === current.id}
                    key={o.id}
                    onClick={() => choosePlan(o.id)}
                  >
                    <span className="option-heading">
                      <span>{o.id === current.id ? <CheckCircle2 size={17} /> : <Leaf size={17} />}</span>
                      <strong>{o.name}</strong>
                    </span>
                    <small>
                      {o.seasons.slice(0, 4).map(x => x.crop ? cn(x.crop, x.cropName) : x.cropName).join(' → ')}
                      {o.seasons.length > 4 ? '…' : ''}
                    </small>
                    <span className="option-metrics">
                      <span>{o.seasons.length} seasons</span>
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
              <span className="eyebrow">PLANTING SCHEDULE</span>
              <h2>{current.name}</h2>
              <p>
                {current.seasons.length} planting seasons over {new Set(current.seasons.map(x => x.year)).size} years
              </p>
            </div>
          </div>

          {/* Centered Download PDF button in place of prototype assumption text */}
          <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 0 20px' }}>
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
                title="When each crop goes in"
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
                          {s.monthRange}{s.cycleDays ? ` · ready in ${aboutTime(s.cycleDays)}` : ''}
                        </p>
                      </div>
                    </div>
                    <p className="reason">{formatWhy(s)}</p>
                    <div className="timeline-tags">
                      <span>Plant in {plainWindow(s.plantingWindow) || s.monthRange}</span>
                      {s.harvestWindow && <span>Harvest around {plainWindow(s.harvestWindow)}</span>}
                      {s.soilHealthAddition && <span>Added for soil recovery</span>}
                    </div>
                    {s.evidence && s.crop && (
                      <details className="why-crop">
                        <summary>Why {cn(s.crop, s.cropName)} here?</summary>
                        <ul>
                          {whyLines(s, i > 0 ? current.seasons[i - 1] : null, cn).map((line, k) => <li key={k}>{line}</li>)}
                        </ul>
                        <p className="data-source">
                          Based on NASA rain records for this area and the Agronex crop guide.
                          {s.evidence.referenceUrl && <> <a href={s.evidence.referenceUrl} target="_blank" rel="noreferrer">More about growing {cn(s.crop, s.cropName)}</a>.</>}
                        </p>
                      </details>
                    )}
                    <details className="expand-details compact">
                      <summary>
                        <span>Tips and crop swap</span>
                        <ChevronDown size={16} />
                      </summary>
                      <p className="muted">
                        {s.spacing && `Spacing: ${s.spacing}. `}
                        {s.pests?.length ? `Watch for: ${s.pests.join(', ')}. ` : ''}
                        {(s.riskNotes || []).join(' ')}
                      </p>
                      <label className="field-label" htmlFor={`swap-${i}`}>
                        Change crop in this season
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
                              {id === 'soil_rest' ? 'Soil rest' : catalog.find(c => c.id === id)?.name || id}
                            </option>
                          ))}
                      </select>
                      <small>Every change is checked against agronomic rotation rules.</small>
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
            <summary>Market prices and money estimates (optional)</summary>
            {moreFinance && <RotationFinance report={report} sessionId={sessionId} />}
          </details>

          {/* Bottom Actions Bar: Back on left, Choose this plan on right, on the same line */}
          <div className="form-actions plan-form-actions">
            {isSavedPlan ? (
              <Button className="plan-back-btn full-width" onClick={onBack}>
                <Home size={18} /> {t('goToHome')}
              </Button>
            ) : (
              <Button kind="outline" className="plan-back-btn" onClick={onBack}>
                <ArrowLeft size={18} /> {t('back') || 'Back'}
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
