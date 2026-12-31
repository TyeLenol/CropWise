import {useState} from 'react';
import {useT} from '../i18n';

type Credit={file:string;page:string;artist:string;license:string;licenseUrl:string};

/** Attribution for the bundled Wikimedia Commons crop photos (required by CC BY / CC BY-SA). */
export function PhotoCredits(){
  const t=useT();
  const [credits,setCredits]=useState<Record<string,Credit>|null>(null);
  const [failed,setFailed]=useState(false);
  return (
    <details
      className="photo-credits"
      onToggle={e=>{
        if(!e.currentTarget.open||credits||failed)return;
        fetch('/crops/credits.json').then(r=>r.ok?r.json():Promise.reject()).then(setCredits).catch(()=>setFailed(true));
      }}
    >
      <summary>{t('Photo credits')}</summary>
      {failed && <p className="muted">{t('Photo credits could not be loaded.')}</p>}
      {credits && (
        <ul>
          {Object.entries(credits).map(([id,c])=>(
            <li key={id}>
              <a href={c.page} target="_blank" rel="noreferrer">{id.replace(/-/g,' ')}</a>
              {c.artist?` by ${c.artist}`:''} · {c.licenseUrl?<a href={c.licenseUrl} target="_blank" rel="noreferrer">{c.license}</a>:c.license}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
