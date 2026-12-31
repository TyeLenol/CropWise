import {cloneElement,useId,useState,type CSSProperties,type ReactElement,type ReactNode} from 'react';
import {useT} from '../i18n';
import {numberProblem,type NumberRule} from '../validation';
import {ArrowLeft,ArrowRight,CheckCircle2,AlertTriangle,LoaderCircle,Leaf,RefreshCw} from 'lucide-react';
export function Button({children,onClick,disabled=false,kind='primary',type='button',className='',style}:{children:ReactNode;onClick?:()=>void|Promise<void>;disabled?:boolean;kind?:'primary'|'secondary'|'outline'|'danger';type?:'button'|'submit';className?:string;style?:CSSProperties}){return <button type={type} onClick={onClick} disabled={disabled} className={`cw-btn cw-${kind} ${className}`} style={style}>{children}</button>}
export function Panel({children,className=''}:{children:ReactNode;className?:string}){return <section className={`cw-panel ${className}`}>{children}</section>}
export function Eyebrow({children}:{children:ReactNode}){return <div className="eyebrow">{children}</div>}
export function Status({children,type='info',onRetry}:{children:ReactNode;type?:'info'|'success'|'error'|'warn';onRetry?:()=>void}){const t=useT();return <div role={type==='error'?'alert':'status'} className={`cw-status ${type}`}>{type==='success'?<CheckCircle2 size={19}/>:type==='error'||type==='warn'?<AlertTriangle size={19}/>:<Leaf size={19}/>}<span>{children}</span>{onRetry&&<button type="button" onClick={onRetry} className="status-retry"><RefreshCw size={15} aria-hidden="true"/>{t('retry')}</button>}</div>}
export function Loading({label}:{label?:string}){const t=useT();return <Panel><div className="loading-box" role="status"><LoaderCircle className="spin" size={28}/><p>{label||t('loading')}</p><div className="skeleton wide"/><div className="skeleton"/></div></Panel>}
export function FieldError({id,children}:{id?:string;children:ReactNode}){return <p id={id} className="field-error" role="alert"><AlertTriangle size={16} aria-hidden="true"/><span>{children}</span></p>}
type FieldInput=ReactElement<{id?:string;'aria-invalid'?:boolean;'aria-describedby'?:string}>;
/** A label, one input or select, and the reason when its answer needs fixing. */
export function Field({label,children,error,className='field'}:{label:string;children:FieldInput;error?:string;className?:string}){
  const made=useId(),id=children.props.id||made;
  return <div className={className}><label htmlFor={id} className="field-label">{label}</label>
    {cloneElement(children,{id,'aria-invalid':error?true:undefined,'aria-describedby':error?`${id}-error`:undefined})}
    {error&&<FieldError id={`${id}-error`}>{error}</FieldError>}</div>;
}
/** A number that is checked when the person leaves it, and again cleared as soon as they type. */
export function NumberField({label,spokenLabel,value,onChange,rule,placeholder,error,after,className}:{
  label:string;spokenLabel?:string;value:string;onChange:(v:string)=>void;rule:NumberRule;placeholder?:string;error?:string;after?:ReactNode;className?:string;
}){
  const t=useT(),id=useId();
  const [found,setFound]=useState('');
  const problem=found?t(found):error;
  const input=<input id={id} type="number" inputMode="decimal" min="0" step="any" placeholder={placeholder} value={value} aria-label={spokenLabel}
    aria-invalid={problem?true:undefined} aria-describedby={problem?`${id}-error`:undefined}
    onChange={e=>{setFound('');onChange(e.target.value);}}
    onBlur={e=>setFound(numberProblem(e.target.value,rule,e.target.validity.badInput))}/>;
  return <div className={className}><label htmlFor={id}>{label}</label>{after?<span className="finance-harvest">{input}{after}</span>:input}
    {problem&&<FieldError id={`${id}-error`}>{problem}</FieldError>}</div>;
}
export function ChoiceGrid({value,onChange,options,cols=2}:{value:string|null;onChange:(v:string)=>void;options:Array<[string,string,string?]>;cols?:2|3}){return <div className={`choice-grid grid-${cols}`}>{options.map(([key,label,hint])=><button key={key} type="button" className={`choice ${value===key?'selected':''}`} aria-pressed={value===key} onClick={()=>onChange(key)}><span>{label}</span>{hint&&<small>{hint}</small>}{value===key&&<CheckCircle2 size={18} className="checkmark"/>}</button>)}</div>}
export function NavButtons({back,next,nextLabel,disabled=false}:{back?:()=>void;next?:()=>void|Promise<void>;nextLabel?:string;disabled?:boolean}){const t=useT();return <div className="form-actions">{back&&<Button kind="outline" onClick={back}><ArrowLeft size={17} aria-hidden="true"/> {t('back')}</Button>}{next&&<Button disabled={disabled} onClick={next}>{nextLabel||t('continue')} <ArrowRight size={17} aria-hidden="true"/></Button>}</div>}
export function SelectOptions({items,empty='Choose…',value,onChange}:{items:Array<[string,string]>;empty?:string;value:string;onChange:(v:string)=>void}){return <select value={value} onChange={e=>onChange(e.target.value)}><option value="">{empty}</option>{items.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>}
