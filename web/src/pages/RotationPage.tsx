import {CropPhoto} from '../components/CropPhoto';
import {useCropName,useT} from '../i18n';
import {RotationFinance} from '../components/RotationFinance';
import {useState} from 'react';
import {CalendarDays,Download,Leaf,ChevronDown,CheckCircle2,ArrowLeft} from 'lucide-react';
import type {RotationReport,RotationOption,FarmProfile,CatalogCrop} from '../types';
import {Panel,Eyebrow,Button,Loading,Status} from '../components/UI';
import {post} from '../api';
import {storeSavedRotation} from '../storage';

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
  if (['tomato', 'okra', 'pepper', 'cabbage'].includes(s.action)) {
    return `${s.cropName} offers strong market return during this growing period.`;
  }
  return `${s.cropName} grows well in this seasonal rainfall and protects soil balance.`;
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
  isSavedPlan = false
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
      a.click();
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
            <div
              className="home-card"
              style={{
                background: '#FDF8E7',
                border: '1.5px solid #F3CA65',
                padding: '16px 20px',
                borderRadius: '14px',
                marginBottom: '16px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#8A5800', fontWeight: 700, fontSize: '1.05rem' }}>
                <span style={{ fontSize: '1.3rem' }}>💡</span>
                <span>Recommended Alternative Plans for Your Farm</span>
              </div>
              <p style={{ margin: '8px 0 0', color: '#6A4300', fontSize: '0.92rem', lineHeight: 1.55 }}>
                {((report as unknown as {alternativeNotice?: string}).alternativeNotice) ||
                  'Your original crop choices could not safely alternate on their own due to family gap and nitrogen balance rules. To save you time, Agronex generated these certified alternative planting plans pairing your crops with soil-restoring legumes.'}
              </p>
            </div>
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
                {current.seasons.length} growing seasons · {current.soilHealth.families} crop families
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
                          {s.monthRange} {s.cycleDays ? `· ${s.cycleDays} days` : ''}
                        </p>
                      </div>
                    </div>
                    <p className="reason">{formatWhy(s)}</p>
                    <div className="timeline-tags">
                      <span>Plant {s.plantingWindow || s.monthRange}</span>
                      {s.harvestWindow && <span>Harvest {s.harvestWindow}</span>}
                      {s.soilHealthAddition && <span>Added for soil recovery</span>}
                    </div>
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
            <Button
              kind="outline"
              className={`plan-back-btn ${isSavedPlan ? 'full-width' : ''}`}
              onClick={onBack}
            >
              <ArrowLeft size={18} /> {t('back') || 'Back'}
            </Button>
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
