/** Checks shared by the forms. Each returns the words to show, or '' when the answer is fine. */

export type NumberRule='aboveZero'|'zeroOrMore';

export function numberProblem(value:string,rule:NumberRule,unreadable=false):string{
  if(!unreadable&&value.trim()==='')return '';
  const n=Number(value);
  if(rule==='aboveZero')return !unreadable&&Number.isFinite(n)&&n>0?'':'Type a number above 0.';
  return !unreadable&&Number.isFinite(n)&&n>=0?'':'Type 0 or a number above it.';
}

export function degreesProblem(value:string,limit:90|180):string{
  const n=Number(value);
  if(value.trim()&&Math.abs(n)<=limit)return '';
  return limit===90?'Type a number between -90 and 90, for example 6.72.':'Type a number between -180 and 180, for example -1.62.';
}

/** After a press on Continue or Save: take the person to the first answer that needs fixing. */
export function goToFirstProblem(){
  requestAnimationFrame(()=>{
    const first=document.querySelector<HTMLElement>('main [aria-invalid="true"], main [data-problem]');
    first?.focus({preventScroll:true});
    first?.scrollIntoView({block:'center'});
  });
}
