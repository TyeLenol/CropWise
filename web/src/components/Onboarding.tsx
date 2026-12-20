import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Contrast,Leaf,Play,Volume2,CaseUpper} from 'lucide-react';
import type {LanguageChoice} from './LanguageGate';

const slides=[
 {icon:Leaf,kicker:'A calmer way to farm',title:'Your farm, made clearer.',copy:'Agronex brings your weather, crop choices and field plan into one focused place.',art:'leaves'},
];

type Props={
  language:LanguageChoice;
  onDone:()=>void;
  onBackToLanguage?:()=>void;
  largeText:boolean;
  onLargeText:()=>void;
  contrast:boolean;
  onContrast:()=>void;
};

export function Onboarding({onDone,onBackToLanguage,largeText,onLargeText,contrast,onContrast}:Props){
 const [step,setStep]=useState(0);
 const headingRef=useRef<HTMLHeadingElement>(null);
 const firstRender=useRef(true);
 // Move focus to the new slide's heading so screen readers announce it (WCAG 2.4.3).
 useEffect(()=>{if(firstRender.current){firstRender.current=false;return;}headingRef.current?.focus({preventScroll:true});},[step]);
 function speak(){
   const text='Welcome to Agronex. Your farm, made clearer.';
   if('speechSynthesis' in window){
     window.speechSynthesis.cancel();
     window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
   }
 }
 const final=step===slides.length;
 const SlideIcon=final?Leaf:slides[step].icon;

 return (
  <main className="onboarding">
   <section className="onboarding-shell" style={{backgroundColor:'rgba(248, 250, 245, 0.95)',boxShadow:'none',backdropFilter:'blur(4px)'}}>
    <div className="onboarding-top">
      <span className="ob-logo" style={{display:'inline-flex',alignItems:'center',gap:'8px'}}>
        <img src="/agronex_link.png" alt="Agronex" style={{height:'24px',width:'auto',borderRadius:'4px',objectFit:'contain'}} />
        <b>agronex.</b>
      </span>
    </div>
    <div className="ob-progress" role="img" aria-label={`Onboarding step ${step+1} of 2`}>
      {[0,1].map(n=><i key={n} className={n<=step?'done':''}/>)}
    </div>

    {final ? (
      <div className="ob-content ob-access">
       <div className="ob-icon"><Volume2/></div>
       <span className="eyebrow">BUILT FOR EVERY FARMER</span>
       <h1 ref={headingRef} tabIndex={-1}>Make Agronex work for you.</h1>
       <p>These settings stay on this device and can be changed any time.</p>
       <div style={{margin:'20px 0',borderTop:'1.5px solid var(--line)'}} />
       <div className="ob-toggles">
         <button type="button" aria-pressed={largeText} onClick={onLargeText}>
           <CaseUpper/><span><strong>Larger text</strong><small>Make every label easier to read</small></span><b>{largeText?'On':'Off'}</b>
         </button>
         <button type="button" aria-pressed={contrast} onClick={onContrast}>
           <Contrast/><span><strong>High contrast</strong><small>Stronger edges and colour separation</small></span><b>{contrast?'On':'Off'}</b>
         </button>
         <button type="button" onClick={speak} aria-label="Listen to guidance aloud">
           <Play/><span><strong>Listen to guidance</strong><small>Hear important information aloud</small></span><b>Try</b>
         </button>
       </div>
      </div>
    ) : (
      <div className="ob-content">
        <div className={`ob-art ${slides[step].art}`}><div className="ob-art-glow"/><SlideIcon/></div>
        <span className="eyebrow">{slides[step].kicker}</span>
        <h1 ref={headingRef} tabIndex={-1}>{slides[step].title}</h1>
        <p>{slides[step].copy}</p>
      </div>
    )}

    {/* Actions: On Screen 1 has Back to Language; Screen 2 is spaced comfortably lower */}
    <div className="ob-actions" style={{marginTop:'clamp(28px, 6vh, 52px)',paddingTop:'12px'}}>
      {step>0 ? (
        <button type="button" className="ob-back" onClick={()=>setStep(n=>n-1)} style={{display:'inline-flex',alignItems:'center',gap:'8px'}} aria-label="Back to previous screen">
          <ArrowLeft size={18}/> <span>Back</span>
        </button>
      ) : onBackToLanguage ? (
        <button type="button" className="ob-back" onClick={onBackToLanguage} title="Change language" style={{display:'inline-flex',alignItems:'center',gap:'8px'}} aria-label="Back to language selection">
          <ArrowLeft size={18}/> <span>Language</span>
        </button>
      ) : (
        <span/>
      )}
      <button type="button" className="ob-next" onClick={()=>final?onDone():setStep(n=>n+1)}>
        {final?<><Check size={18}/> Enter Agronex</>:<>Continue <ArrowRight size={18}/></>}
      </button>
    </div>
   </section>
  </main>
 );
}
