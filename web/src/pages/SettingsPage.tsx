import {ArrowLeft} from 'lucide-react';
import {HowItWorks} from '../components/HowItWorks';
import {SettingsSections} from '../components/SettingsSections';
import type {Preferences} from '../hooks/usePreferences';
import {useT} from '../i18n';

export function SettingsPage({prefs,onBack}:{prefs:Preferences;onBack:()=>void}){
  const t=useT();
  return (
    <div className="settings-page-container">
      <header className="page-head">
        <button type="button" className="page-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true"/> {t('back')}</button>
        <h1>{t('settings')}</h1>
        <p className="page-head-sub">{t('Language, reading comfort and your saved farm data.')}</p>
      </header>
      <SettingsSections prefs={prefs} className="home-card" heading="h2"/>
      <HowItWorks className="home-card"/>
    </div>
  );
}
