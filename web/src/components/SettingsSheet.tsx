import {Settings,X} from 'lucide-react';
import type {Preferences} from '../hooks/usePreferences';
import {useT} from '../i18n';
import {Dialog} from './Dialog';
import {SettingsSections} from './SettingsSections';

export function SettingsSheet({prefs,location,onClose}:{prefs:Preferences;location:string|null;onClose:()=>void}){
  const t=useT();
  return (
    <Dialog className="settings-scrim" labelledBy="settings-title" onClose={onClose}>
      <div className="settings-sheet">
        <div className="settings-grab" aria-hidden="true"/>
        <header>
          <div className="settings-title">
            <span><Settings size={20} aria-hidden="true"/></span>
            <h2 id="settings-title">{t('settings')}</h2>
          </div>
          <button type="button" className="settings-close" aria-label={t('close')} onClick={onClose}><X size={20}/></button>
        </header>
        <SettingsSections prefs={prefs} className="settings-section" heading="h3" farm={location}/>
        <button type="button" className="settings-done" onClick={onClose}>{t('Done')}</button>
      </div>
    </Dialog>
  );
}
