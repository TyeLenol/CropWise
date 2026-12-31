import {useLayoutEffect,useRef,type ReactNode} from 'react';

/**
 * The one dialog used across the app. The browser's own <dialog> keeps Tab inside it,
 * makes the page behind it inactive and closes on Escape; we return focus to the button that opened it,
 * or to the page when that button is gone.
 */
export function Dialog({label,labelledBy,className,onClose,busy=false,children}:{
  label?:string;labelledBy?:string;className:string;onClose:()=>void;busy?:boolean;children:ReactNode;
}){
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!,opener=document.activeElement as HTMLElement|null;
    el.showModal();
    return ()=>{el.close();(opener?.isConnected?opener:document.getElementById('main-content'))?.focus();};
  },[]);
  return (
    <dialog
      ref={ref}
      className={`cw-dialog ${className}`}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={e=>{e.preventDefault();if(!busy)onClose();}}
      onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}
    >
      {children}
    </dialog>
  );
}
