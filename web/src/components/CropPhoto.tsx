import {useState} from 'react';
import {useDataSaver} from '../dataSaver';

// Photos live in /public/crops/<crop-id>.webp (480×360, ~15–30 KB each), downloaded from
// Wikimedia Commons with their licences recorded in /public/crops/credits.json.
// They are self-hosted on purpose: hotlinking Commons gets rate-limited, and farmers on slow
// networks should not depend on a third-party CDN for every crop card.

const FALLBACK:Record<string,string>={
  maize:'🌽',tomato:'🍅',cassava:'🥔',rice:'🌾',groundnut:'🥜',onion:'🧅',carrot:'🥕',cabbage:'🥬',
  pineapple:'🍍',banana:'🍌',plantain:'🍌','sweet-potato':'🍠',yam:'🍠','chilli-pepper':'🌶️',
  'sweet-pepper':'🫑',watermelon:'🍉',pumpkin:'🎃',cucumber:'🥒',eggplant:'🍆',garlic:'🧄',cocoa:'🍫',soil_rest:'🌿'
};

/** Normalises ids like `sweet_potato` (older code) to the catalogue's `sweet-potato`. */
export const cropKey=(id:string)=>id.trim().toLowerCase().replace(/_/g,'-');

export function CropPhoto({id,legume=false,className='',eager=false}:{id:string;legume?:boolean;className?:string;eager?:boolean}){
  const key=cropKey(id);
  const [failed,setFailed]=useState(key==='soil-rest'||key==='soil_rest');
  const [dataSaver]=useDataSaver();
  if(failed||dataSaver){
    return (
      <span className={`crop-photo crop-photo-fallback ${className}`} aria-hidden="true">
        {FALLBACK[key]||FALLBACK[id]||(legume?'🫘':'🌱')}
      </span>
    );
  }
  return (
    <img
      className={`crop-photo ${className}`}
      src={`/crops/${key}.webp`}
      alt=""
      width={480}
      height={360}
      loading={eager?'eager':'lazy'}
      decoding="async"
      onError={()=>setFailed(true)}
    />
  );
}
