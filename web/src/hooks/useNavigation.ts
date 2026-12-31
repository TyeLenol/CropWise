import {useCallback,useEffect,useRef,useState} from 'react';
import {isInitialFarmCompleted,keys,read,store} from '../storage';

export type View='home'|'farms'|'farm-detail'|'farm-map'|'market'|'settings'|'wizard';
export type Place={view:View;step:number;farmId?:string};

const STEPS=['','location','seasons','crops','details','plan'];
const VIEWS:View[]=['home','farms','farm-map','market','settings'];
const address=(p:Place)=>'#/'+(p.view==='wizard'?STEPS[p.step]:p.view==='farm-detail'?`farm/${p.farmId}`:p.view);
const same=(a:Place,b:Place)=>address(a)===address(b);

function fromAddress(hash:string):Place|null{
  const [name,id]=hash.replace(/^#\//,'').split('/');
  const step=STEPS.indexOf(name);
  if(name&&step>0)return {view:'wizard',step};
  if(name==='farm'&&id)return {view:'farm-detail',step:1,farmId:id};
  return VIEWS.includes(name as View)?{view:name as View,step:1}:null;
}

/** Which page is open. Each page has an address, so the phone's Back button goes to the page before. */
export function useNavigation(onReturn:(p:Place)=>void){
  const [place,setPlace]=useState<Place>(()=>{
    const step=Math.max(1,Math.min(5,Number(read(keys.step,1))||1));
    const saved:Place={view:isInitialFarmCompleted()?read<View>(keys.view,'home'):'wizard',step};
    if(saved.view==='farm-detail')saved.view='farms';
    const asked=fromAddress(location.hash);
    // Before the first farm is finished, only the setup steps already reached can be opened.
    const start=asked&&(isInitialFarmCompleted()||(asked.view==='wizard'&&asked.step<=step))?asked:saved;
    history.replaceState(null,'',address(start));
    return start;
  });
  const current=useRef(place);
  const show=useCallback((p:Place)=>{
    current.current=p;setPlace(p);
    store(keys.view,p.view);
    if(p.view==='wizard')store(keys.step,p.step);
  },[]);
  const open=useCallback((p:Place,replace=false)=>{
    if(!same(p,current.current)){
      if(replace)history.replaceState(null,'',address(p));else history.pushState(null,'',address(p));
    }
    show(p);
    window.scrollTo(0,0);
  },[show]);
  const returned=useRef(onReturn);
  returned.current=onReturn;
  useEffect(()=>{
    const back=()=>{
      const p=fromAddress(location.hash);
      if(!p||same(p,current.current))return;
      show(p);returned.current(p);
    };
    window.addEventListener('popstate',back);
    return ()=>window.removeEventListener('popstate',back);
  },[show]);
  return {
    ...place,open,current,
    go:useCallback((step:number)=>open({view:'wizard',step}),[open]),
    goTo:useCallback((view:View,farmId?:string)=>open({view,step:current.current.step,farmId}),[open]),
  };
}
