/** Ordinary requests give up after 20 seconds. Climate and plans may wait for NASA, so they ask for longer. */
const TIMEOUT_MS=20000;
export class ApiError extends Error {constructor(message:string,public status:number){super(message);}}
export async function api<T>(url:string,options:RequestInit={},timeout=TIMEOUT_MS):Promise<T>{
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const response=await fetch(url,{...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers},signal:ctrl.signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new ApiError(typeof data.detail==='string'?data.detail:'Something went wrong. Please try again.',response.status);
  return data as T;
 }catch(err){
  if(err instanceof ApiError)throw err;
  throw new Error(err instanceof Error&&err.name==='AbortError'?'This is taking too long. Check your connection and try again.':'We could not reach Agronex. Check your connection and try again.');
 }
 finally{clearTimeout(timer);}
}
export const post = <T>(url:string,body:unknown,timeout?:number)=>api<T>(url,{method:'POST',body:JSON.stringify(body)},timeout);
export const query=(v:string|number)=>encodeURIComponent(String(v));
