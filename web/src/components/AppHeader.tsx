import {Globe,Volume2,VolumeX} from 'lucide-react';
import {useT,type Language} from '../i18n';
import {pageSummary,useSpeech} from '../speech';
import {LanguageOptions} from './LanguageGate';

export function AppHeader({language,onLanguage,onHome}:{language:Language;onLanguage:(l:Language)=>void;onHome:()=>void}){
  const t=useT();
  const {speaking,message,toggle}=useSpeech('page',language);
  return (
    <header className="app-header">
      <div className="header-inner">
        <button type="button" className="brand" onClick={onHome} aria-label={`Agronex, ${t('home')}`}>
          <img src="/agronex-mark.png" alt="" width={34} height={34}/>
          <span>AGRONEX</span>
        </button>
        <div className="header-language">
          <Globe size={16} aria-hidden="true"/>
          <select value={language} onChange={e=>onLanguage(e.target.value as Language)} aria-label={t('Language')}>
            <LanguageOptions/>
          </select>
        </div>
        <button type="button" className="quick-listen" onClick={()=>void toggle(pageSummary())}>
          {speaking?<VolumeX size={17} aria-hidden="true"/>:<Volume2 size={17} aria-hidden="true"/>}
          <span>{speaking?t('stop'):t('listen')}</span>
        </button>
      </div>
      <p className="speech-note" role="status">{message}</p>
    </header>
  );
}
