import {useState} from 'react';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {ArrowLeft,ArrowRight,Check,Contrast,Leaf,Play,Volume2,Sprout,CaseUpper} from 'lucide-react';
import type {LanguageChoice} from './LanguageGate';

const slides=[
 {icon:Leaf,kicker:'A calmer way to farm',title:'Your farm, made clearer.',copy:'CropWise brings your weather, crop choices and field plan into one focused place.',art:'leaves'},
];
type Props={language:LanguageChoice;onDone:()=>void;largeText:boolean;onLargeText:()=>void;contrast:boolean;onContrast:()=>void};
export function Onboarding({language,onDone,largeText,onLargeText,contrast,onContrast}:Props){
 const [step,setStep]=useState(0); const reduced=useReducedMotion();
 function speak(){const text='Welcome to CropWise. Your farm, made clearer.';if('speechSynthesis'in window){window.speechSynthesis.cancel();window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));}}
 const final=step===slides.length;
 const SlideIcon=final?Leaf:slides[step].icon;
 return <main className="onboarding">
  <section className="onboarding-shell" style={{backgroundColor:'rgba(248, 250, 245, 0.9)',boxShadow:'none',backdropFilter:'blur(4px)'}}>
   <div className="onboarding-top"><span className="ob-logo"><Leaf size={18}/><b>cropwise.</b></span></div>
   <div className="ob-progress" aria-label={`Onboarding step ${step+1} of 2`}>{[0,1].map(n=><i key={n} className={n<=step?'done':''}/>)}</div>
   <AnimatePresence mode="wait">
    {final?<motion.div key="access" initial={reduced?false:{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-18}} className="ob-content ob-access">
     <div className="ob-icon"><Volume2/></div><span className="eyebrow">BUILT FOR EVERY FARMER</span><h1>Make CropWise work for you.</h1><p>These settings stay on this device and can be changed any time.</p>
     <div className="access-preview"><div><strong>Readable by design</strong><small>Try the options below in this preview.</small></div><div className="preview-row"><CaseUpper/><span className={largeText?'preview-large':''}>Clear, useful farming guidance</span></div></div>
     <div className="ob-toggles"><button aria-pressed={largeText} onClick={onLargeText}><CaseUpper/><span><strong>Larger text</strong><small>Make every label easier to read</small></span><b>{largeText?'On':'Off'}</b></button><button aria-pressed={contrast} onClick={onContrast}><Contrast/><span><strong>High contrast</strong><small>Stronger edges and colour separation</small></span><b>{contrast?'On':'Off'}</b></button><button onClick={speak}><Play/><span><strong>Listen to guidance</strong><small>Hear important information aloud</small></span><b>Try</b></button></div>
    </motion.div>:
    <motion.div key={step} initial={reduced?false:{opacity:0,x:18}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-18}} className="ob-content">
      <div className={`ob-art ${slides[step].art}`}><div className="ob-art-glow"/><SlideIcon/></div>
      <span className="eyebrow">{slides[step].kicker}</span><h1>{slides[step].title}</h1><p>{slides[step].copy}</p>
    </motion.div>}
   </AnimatePresence>
   <div className="ob-actions">{step>0?<button className="ob-back" onClick={()=>setStep(n=>n-1)}><ArrowLeft/> Back</button>:<span/>}<button className="ob-next" onClick={()=>final?onDone():setStep(n=>n+1)}>{final?<><Check/> Enter CropWise</>:<>Continue <ArrowRight/></>}</button></div>
  </section>
 </main>;
}
