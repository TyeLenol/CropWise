import {useT} from '../i18n';
import {Button} from './UI';

/** Setting up a farm takes five steps: place, seasons, crops, questions, plan. */
export const SETUP_STEPS=5;
export function StepLabel({step}:{step:number}){
  const t=useT();
  return <span className="step-label">{t('Step {{step}} of {{total}}',{step,total:SETUP_STEPS})}</span>;
}

export function SetupHeader({step,adding,onStep,onLeave}:{step:number;adding:boolean;onStep:(n:number)=>void;onLeave?:()=>void}){
  const t=useT();
  const names=['location','growingSeasons','chooseCrops'];
  return (
    <div className="wizard-card">
      <div className="wizard-top">
        <strong className="eyebrow">{t(adding?'Add another farm':'Set up your farm')}</strong>
        <StepLabel step={step}/>
        {onLeave&&<Button kind="outline" onClick={onLeave}>{t('cancel')}</Button>}
      </div>
      <div className="main-progress" aria-hidden="true"><div style={{width:`${step/SETUP_STEPS*100}%`}}/></div>
      <nav className="stage-nav" aria-label={t('Setup steps')}>
        {names.map((name,i)=>(
          <button key={name} type="button" onClick={()=>onStep(i+1)} disabled={adding&&step===1&&i>0} aria-current={step===i+1?'step':undefined}
            className={step===i+1?'current':step>i+1?'done':''}>
            <span className="stage-index" aria-hidden="true">{step>i+1?'✓':i+1}</span>
            <span className="stage-name">{t(name)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
