const TIMEOUT_MS=190000;
export class ApiError extends Error {constructor(message:string,public status:number){super(message);}}
export async function api<T>(url:string,options:RequestInit ={},timeout=TIMEOUT_MS):Promise<T>{
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  const response=await fetch(url,{...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers},signal:ctrl.signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new ApiError(typeof data.detail==='string'?data.detail:`Server returned ${response.status}`,response.status);
  return data as T;
 }catch(err){if(err instanceof Error && err.name==='AbortError')throw new Error('The request timed out. Check your connection and retry. No sample data was substituted.');throw err;}
 finally{clearTimeout(timer);}
}
export const post = <T>(url:string,body:unknown)=>api<T>(url,{method:'POST',body:JSON.stringify(body)});
export const query=(v:string|number)=>encodeURIComponent(String(v));
