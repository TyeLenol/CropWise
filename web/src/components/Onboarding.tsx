import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,CaseUpper,Check,Contrast,Leaf,Volume2,VolumeX} from 'lucide-react';
import type {Preferences} from '../hooks/usePreferences';
import {useT} from '../i18n';
import {useSpeech} from '../speech';

export function Onboarding({prefs,onDone,onBackToLanguage}:{prefs:Preferences;onDone:()=>void;onBackToLanguage:()=>void}){
  const t=useT();
  const [step,setStep]=useState(0);
  const {speaking,message,toggle}=useSpeech('onboarding',prefs.language||'en');
  // Focus follows to the new screen's heading, so screen readers announce it (WCAG 2.4.3).
  const heading=useRef<HTMLHeadingElement>(null),first=useRef(true);
  useEffect(()=>{if(first.current){first.current=false;return;}heading.current?.focus({preventScroll:true});},[step]);
  const intro=t('Agronex brings your weather, crop choices and planting plan into one place.');
  const last=step===1;
  return (
    <main className="onboarding">
      <section className="onboarding-shell">
        <div className="onboarding-top">
          <span className="ob-logo"><img src="/agronex_link.png" alt="" width={24} height={24}/><b>agronex.</b></span>
        </div>
        <div className="ob-progress" role="img" aria-label={t('Step {{step}} of {{total}}',{step:step+1,total:2})}>
          {[0,1].map(n=><i key={n} className={n<=step?'done':''}/>)}
        </div>
        {last?(
          <div className="ob-content ob-access">
            <h1 ref={heading} tabIndex={-1}>{t('Make Agronex easy for you to read.')}</h1>
            <p>{t('You can change these at any time in Settings.')}</p>
            <div className="ob-toggles">
              <button type="button" aria-pressed={prefs.largeText} onClick={prefs.toggleLargeText}>
                <CaseUpper aria-hidden="true"/><span><strong>{t('Larger text')}</strong><small>{t('Make every word bigger')}</small></span><b>{t(prefs.largeText?'On':'Off')}</b>
              </button>
              <button type="button" aria-pressed={prefs.contrast} onClick={prefs.toggleContrast}>
                <Contrast aria-hidden="true"/><span><strong>{t('High contrast')}</strong><small>{t('Darker text and stronger edges for bright sunlight')}</small></span><b>{t(prefs.contrast?'On':'Off')}</b>
              </button>
              <button type="button" onClick={()=>void toggle(intro)}>
                {speaking?<VolumeX aria-hidden="true"/>:<Volume2 aria-hidden="true"/>}
                <span><strong>{t(speaking?'stop':'listen')}</strong><small>{t('Try hearing Agronex read aloud')}</small></span>
              </button>
            </div>
            <p className="speech-note" role="status">{message}</p>
          </div>
        ):(
          <div className="ob-content">
            <div className="ob-art leaves"><div className="ob-art-glow"/><Leaf aria-hidden="true"/></div>
            <h1 ref={heading} tabIndex={-1}>{t('Your farm, made clearer.')}</h1>
            <p>{intro}</p>
          </div>
        )}
        <div className="ob-actions">
          <button type="button" className="ob-back" onClick={last?()=>setStep(0):onBackToLanguage}>
            <ArrowLeft size={18} aria-hidden="true"/> <span>{t(last?'back':'Language')}</span>
          </button>
          <button type="button" className="ob-next" onClick={last?onDone:()=>setStep(1)}>
            {last?<><Check size={18} aria-hidden="true"/> {t('Enter Agronex')}</>:<>{t('continue')} <ArrowRight size={18} aria-hidden="true"/></>}
          </button>
        </div>
      </section>
    </main>
  );
}
