import {useState,type ReactNode} from 'react';
import {Eye,Globe,Languages,MapPin,Trash2} from 'lucide-react';
import {deleteEverything} from '../farms';
import {useDataSaver} from '../dataSaver';
import type {Preferences} from '../hooks/usePreferences';
import {useT,type Language} from '../i18n';
import {ResetDialog} from './ConfirmModal';
import {LanguageOptions} from './LanguageGate';
import {PrivacyNote} from './PrivacyNote';

/** The same three settings groups on the laptop page and the phone sheet. */
export function SettingsSections({prefs,className,heading:Heading,farm}:{prefs:Preferences;className:string;heading:'h2'|'h3';farm?:string|null}){
  const t=useT();
  const [dataSaver,toggleDataSaver]=useDataSaver();
  const [asking,setAsking]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');

  async function reset(){
    setBusy(true);setError('');
    try{
      await deleteEverything();
      window.location.replace('/app');
    }catch(e){
      setBusy(false);
      setError(`${t('Nothing was deleted.')} ${e instanceof Error?e.message:''}`);
    }
  }
  const group=(icon:ReactNode,title:string,intro:string,body:ReactNode)=>(
    <section className={className}>
      <div className="settings-section-title">
        {icon}
        <div><Heading>{t(title)}</Heading>{intro&&<p>{t(intro)}</p>}</div>
      </div>
      {body}
    </section>
  );
  return (
    <>
      {group(<Languages size={20} aria-hidden="true"/>,'Language','Choose the language for reading and listening.',
        <>
          <div className="header-language settings-language">
            <Globe size={18} aria-hidden="true"/>
            <select value={prefs.language||'en'} onChange={e=>prefs.changeLanguage(e.target.value as Language)} aria-label={t('Language')}>
              <LanguageOptions/>
            </select>
          </div>
          <p className="settings-note">{t('Twi and Ewe are only partly translated. Words without a translation stay in English.')}</p>
        </>
      )}
      {group(<Eye size={20} aria-hidden="true"/>,'Reading comfort','Make the screen easier to read outside.',
        <div className="settings-toggles">
          <SettingToggle on={prefs.contrast} onClick={prefs.toggleContrast} title="High contrast" copy="Darker text and stronger edges for bright sunlight"/>
          <SettingToggle on={prefs.largeText} onClick={prefs.toggleLargeText} title="Larger text" copy="Make every word bigger"/>
          <SettingToggle on={prefs.reduceMotion} onClick={prefs.toggleReduceMotion} title="Reduce motion" copy="Turn off moving effects"/>
          <SettingToggle on={dataSaver} onClick={toggleDataSaver} title="Data saver" copy="Hide photos to use less mobile data"/>
        </div>
      )}
      {group(<MapPin size={20} aria-hidden="true"/>,'Your farm data','',
        <>
          <PrivacyNote className="settings-privacy"/>
          {farm!==undefined&&<div className="device-summary"><span>{t('Open farm')}:</span><strong>{farm||t('No farm yet')}</strong></div>}
          <button type="button" className="settings-reset" onClick={()=>{setError('');setAsking(true);}} aria-haspopup="dialog">
            <Trash2 size={17} aria-hidden="true"/> {t('Delete all my farm data')}
          </button>
        </>
      )}
      {asking&&<ResetDialog busy={busy} error={error} onConfirm={reset} onCancel={()=>setAsking(false)}/>}
    </>
  );
}

function SettingToggle({on,onClick,title,copy}:{on:boolean;onClick:()=>void;title:string;copy:string}){
  const t=useT();
  return (
    <button type="button" className="settings-toggle" aria-pressed={on} onClick={onClick}>
      <span><strong>{t(title)}</strong><small>{t(copy)}</small></span>
      <b>{t(on?'On':'Off')}</b>
    </button>
  );
}
