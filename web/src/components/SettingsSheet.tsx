import {useEffect,useRef,useState} from 'react';
import {ConfirmModal} from './ConfirmModal';
import {useDataSaver} from '../dataSaver';
import {Accessibility,Languages,MapPin,RotateCcw,ShieldCheck,X,Globe} from 'lucide-react';
import type {LanguageChoice} from './LanguageGate';
import type {TranslationState} from './LiveTranslation';

type Props = {
  language: LanguageChoice;
  onLanguage: (language: LanguageChoice) => void;
  largeText: boolean;
  onLargeText: () => void;
  contrast: boolean;
  onContrast: () => void;
  reduceMotion: boolean;
  onReduceMotion: () => void;
  translationState: TranslationState;
  location: string | null;
  onClose: () => void;
  onReset: () => void;
};

export function SettingsSheet({
  language,
  onLanguage,
  largeText,
  onLargeText,
  contrast,
  onContrast,
  reduceMotion,
  onReduceMotion,
  translationState,
  location,
  onClose,
  onReset
}: Props) {
  const close = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  // Reset wipes every saved farm on this device, so it gets the same confirmation as the Settings page.
  const [confirmReset, setConfirmReset] = useState(false);
  const [dataSaver, toggleDataSaver] = useDataSaver();
  const confirmOpen = useRef(false);
  confirmOpen.current = confirmReset;

  useEffect(() => {
    close.current?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !sheet.current || confirmOpen.current) return;
      const focusable = [
        ...sheet.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]),select:not([disabled]),input:not([disabled]),a[href]'
        )
      ];
      if (!focusable.length) return;
      const first = focusable[0],
        last = focusable.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trap);
    return () => window.removeEventListener('keydown', trap);
  }, []);

  return (
    <div className="settings-scrim" role="presentation" onMouseDown={onClose}>
      <section
        ref={sheet}
        className="settings-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="settings-grab" aria-hidden="true" />

        <header>
          <div className="settings-title">
            <span>
              <Accessibility size={20} />
            </span>
            <div>
              <p>PREFERENCES</p>
              <h2 id="settings-title">App Settings</h2>
            </div>
          </div>
          <button ref={close} type="button" className="settings-close" aria-label="Close settings" onClick={onClose}>
            <X size={20} />
          </button>
        </header>

        {/* 1. Language & Voice Preferences */}
        <section className="settings-section">
          <div className="settings-section-title">
            <Languages size={18} />
            <div>
              <h3>Language & Voice</h3>
              <p>Select your language for advice and audio notes.</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <div className="header-language" style={{ flex: 1, minHeight: 44 }}>
              <Globe size={18} />
              <select
                value={language || 'en'}
                onChange={e => onLanguage(e.target.value as LanguageChoice)}
                aria-label="App language"
                style={{ width: '100%', fontSize: '0.95rem' }}
              >
                <option value="en">English (Default)</option>
                <option value="tw">Twi (Asante & Akuapem)</option>
                <option value="ee">Eʋegbe (Ewe)</option>
              </select>
            </div>
          </div>
          <small style={{ display: 'block', color: 'var(--ink-soft)', marginTop: 8 }}>
            Audio narration and local terms powered by Khaya AI translation.
          </small>
        </section>

        {/* 2. Field Reading & Accessibility */}
        <section className="settings-section">
          <div className="settings-section-title">
            <ShieldCheck size={18} />
            <div>
              <h3>Field Reading & Display</h3>
              <p>Optimise readability under direct sunlight and outdoor conditions.</p>
            </div>
          </div>
          <div className="settings-toggles">
            <SettingToggle
              active={contrast}
              onClick={onContrast}
              title="High contrast"
              copy="Sharpen borders and boost color contrast for bright sunlight."
            />
            <SettingToggle
              active={largeText}
              onClick={onLargeText}
              title="Larger text"
              copy="Enlarge button and schedule labels for easier reading."
            />
            <SettingToggle
              active={reduceMotion}
              onClick={onReduceMotion}
              title="Reduce motion"
              copy="Keep screen transitions calm and instant."
            />
            <SettingToggle
              active={dataSaver}
              onClick={toggleDataSaver}
              title="Data saver"
              copy="Hide photos to use less mobile data."
            />
          </div>
        </section>

        {/* 3. Farm Data & Storage */}
        <section className="settings-section">
          <div className="settings-section-title">
            <MapPin size={18} />
            <div>
              <h3>Farm Data & Storage</h3>
              <p>Your saved crop plans and boundaries stay private on this device.</p>
            </div>
          </div>
          <div className="device-summary">
            <span>Active location:</span>
            <strong>{location || 'No active farm set'}</strong>
          </div>
          <button className="settings-reset" onClick={() => setConfirmReset(true)} aria-haspopup="dialog" style={{ marginTop: 12 }}>
            <RotateCcw size={17} /> Reset local farm data
          </button>
        </section>

        <button type="button" className="settings-done" onClick={onClose}>
          Done
        </button>
      </section>
      <div onMouseDown={event => event.stopPropagation()}>
      <ConfirmModal
        open={confirmReset}
        title="Reset local farm data?"
        message="This removes every saved farm, crop plan and cached result on this device. It cannot be undone."
        confirmLabel="Reset all data"
        onConfirm={() => {
          setConfirmReset(false);
          onReset();
        }}
        onCancel={() => setConfirmReset(false)}
      />
      </div>
    </div>
  );
}

function SettingToggle({
  active,
  onClick,
  title,
  copy
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  copy: string;
}) {
  return (
    <button type="button" className="settings-toggle" aria-pressed={active} onClick={onClick}>
      <span>
        <strong>{title}</strong>
        <small>{copy}</small>
      </span>
      <b>{active ? 'ON' : 'OFF'}</b>
    </button>
  );
}
