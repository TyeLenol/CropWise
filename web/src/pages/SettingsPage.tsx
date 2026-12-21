import {useState} from 'react';
import {ArrowLeft,Languages,MapPin,RotateCcw,ShieldCheck,CheckCircle2,Globe} from 'lucide-react';
import {Button,Status} from '../components/UI';
import {ConfirmModal} from '../components/ConfirmModal';
import {HowItWorks} from '../components/HowItWorks';
import {useDataSaver} from '../dataSaver';
import type {LanguageChoice} from '../components/LanguageGate';

export function SettingsPage({
  onBack,
  language: parentLanguage,
  onChangeLanguage,
  largeText: parentLargeText,
  onToggleLargeText,
  contrast: parentContrast,
  onToggleContrast,
  reduceMotion: parentReduceMotion,
  onToggleReduceMotion,
  location: _location,
  onResetSession
}: {
  onBack: () => void;
  language?: LanguageChoice | null;
  onChangeLanguage?: (v: LanguageChoice) => void;
  largeText?: boolean;
  onToggleLargeText?: () => void;
  contrast?: boolean;
  onToggleContrast?: () => void;
  reduceMotion?: boolean;
  onToggleReduceMotion?: () => void;
  location?: unknown;
  onResetSession?: (skipConfirm?: boolean) => void;
}) {
  const [internalLargeText, setInternalLargeText] = useState(() => localStorage.getItem('Agronex.large-text') === 'true');
  const [internalContrast, setInternalContrast] = useState(() => localStorage.getItem('Agronex.high-contrast') === 'true');
  const [internalReduceMotion, setInternalReduceMotion] = useState(() => localStorage.getItem('Agronex.reduce-motion') === 'true');
  const [internalLanguage, setInternalLanguage] = useState<LanguageChoice>(
    () => (localStorage.getItem('Agronex.language') as LanguageChoice) || 'en'
  );
  const [dataSaver, toggleDataSaver] = useDataSaver();
  const [resetDone, setResetDone] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);

  const largeText = parentLargeText !== undefined ? parentLargeText : internalLargeText;
  const contrast = parentContrast !== undefined ? parentContrast : internalContrast;
  const reduceMotion = parentReduceMotion !== undefined ? parentReduceMotion : internalReduceMotion;
  const language = parentLanguage || internalLanguage;

  const toggleLargeText = () => {
    if (onToggleLargeText) {
      onToggleLargeText();
    } else {
      setInternalLargeText(v => {
        localStorage.setItem('Agronex.large-text', String(!v));
        return !v;
      });
    }
  };

  const toggleContrast = () => {
    if (onToggleContrast) {
      onToggleContrast();
    } else {
      setInternalContrast(v => {
        localStorage.setItem('Agronex.high-contrast', String(!v));
        return !v;
      });
    }
  };

  const toggleReduceMotion = () => {
    if (onToggleReduceMotion) {
      onToggleReduceMotion();
    } else {
      setInternalReduceMotion(v => {
        localStorage.setItem('Agronex.reduce-motion', String(!v));
        return !v;
      });
    }
  };

  const handleLanguage = (lang: LanguageChoice) => {
    if (onChangeLanguage) {
      onChangeLanguage(lang);
    } else {
      setInternalLanguage(lang);
      localStorage.setItem('Agronex.language', lang);
    }
  };

  const handleConfirmReset = () => {
    setShowResetModal(false);
    if (onResetSession) {
      onResetSession(true);
    } else {
      localStorage.clear();
      setResetDone(true);
      setTimeout(() => (window.location.href = '/'), 1200);
    }
  };

  return (
    <div className="settings-page-container space-y-4" style={{ maxWidth: '48rem' }}>
      <header className="page-head">
        <button type="button" className="page-back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Back
        </button>
        <h1>Settings</h1>
        <p className="page-head-sub">Language, reading comfort and the farm data stored on this device.</p>
      </header>

      {resetDone && <Status type="success">Local farm data reset. Refreshing app…</Status>}

      {/* Language Section */}
      <section className="home-card">
        <div className="section-head-simple">
          <div className="flex items-center gap-2">
            <Languages size={20} className="text-leaf" />
            <h2>Language & Voice</h2>
          </div>
        </div>
        <p className="text-sm text-ink-soft mb-3">Choose the language for guidance and spoken notes.</p>
        <div className="header-language" style={{ minHeight: 46 }}>
          <Globe size={18} />
          <select
            value={language || 'en'}
            onChange={e => handleLanguage(e.target.value as LanguageChoice)}
            aria-label="App language"
            style={{ width: '100%', fontSize: '0.95rem' }}
          >
            <option value="en">English (Default)</option>
            <option value="tw">Twi (Asante & Akuapem)</option>
            <option value="ee">Eʋegbe (Ewe)</option>
          </select>
        </div>
      </section>

      {/* Reading & Display */}
      <section className="home-card">
        <div className="section-head-simple">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-leaf" />
            <h2>Field Reading Comfort</h2>
          </div>
        </div>
        <p className="text-sm text-ink-soft mb-3">Adjust display for direct sunlight and contrast.</p>
        <div className="settings-toggles">
          <button type="button" className="settings-toggle" aria-pressed={contrast} onClick={toggleContrast}>
            <span>
              <strong>High contrast</strong>
              <small>Sharpen text edges and outlines in bright sunlight</small>
            </span>
            <b>{contrast ? 'ON' : 'OFF'}</b>
          </button>
          <button type="button" className="settings-toggle" aria-pressed={largeText} onClick={toggleLargeText}>
            <span>
              <strong>Larger text</strong>
              <small>Enlarge body labels and buttons</small>
            </span>
            <b>{largeText ? 'ON' : 'OFF'}</b>
          </button>
          <button type="button" className="settings-toggle" aria-pressed={reduceMotion} onClick={toggleReduceMotion}>
            <span>
              <strong>Reduce motion</strong>
              <small>Minimize animations and screen transitions</small>
            </span>
            <b>{reduceMotion ? 'ON' : 'OFF'}</b>
          </button>
          <button type="button" className="settings-toggle" aria-pressed={dataSaver} onClick={toggleDataSaver}>
            <span>
              <strong>Data saver</strong>
              <small>Hide photos to use less mobile data</small>
            </span>
            <b>{dataSaver ? 'ON' : 'OFF'}</b>
          </button>
        </div>
      </section>

      {/* Project Overview for Judges & Reviewers */}
      <section className="home-card">
        <div className="section-head-simple">
          <div className="flex items-center gap-2">
            <Globe size={20} className="text-leaf" />
            <h2>NASA Space Apps 2026</h2>
          </div>
        </div>
        <p className="text-sm text-ink-soft mb-3">
          Explore the project story, satellite data sources, and evidence breakdown.
        </p>
        <a
          href="/landing"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            textDecoration: 'none',
            background: 'var(--brand, #1b4d2e)',
            color: '#ffffff',
            padding: '12px 20px',
            borderRadius: '10px',
            fontSize: '0.92rem',
            fontWeight: 600,
            width: '100%',
            boxSizing: 'border-box',
            transition: 'opacity 0.2s'
          }}
        >
          View Landing Page & Project Story
        </a>
      </section>

      {/* Farm Data & Privacy */}
      <section className="home-card">
        <div className="section-head-simple">
          <div className="flex items-center gap-2">
            <MapPin size={20} className="text-leaf" />
            <h2>Data & Privacy</h2>
          </div>
        </div>
        <p className="text-sm text-ink-soft mb-3">
          Your farm plans and boundary pins are stored entirely on this device.
        </p>
        <button
          type="button"
          className="settings-reset"
          onClick={() => setShowResetModal(true)}
          aria-haspopup="dialog"
        >
          <RotateCcw size={17} /> Reset all local farm data
        </button>
      </section>

      <HowItWorks className="home-card" />

      {/* Modern Accessible Confirmation Modal */}
      <ConfirmModal
        open={showResetModal}
        title="Reset all local farm data?"
        message={
          <>
            <p style={{ margin: 0 }}>
              Are you sure you want to reset all saved farm profiles, crop plans, and cached data on this device?
            </p>
            <p style={{ margin: '8px 0 0', color: 'var(--ink-soft)', fontSize: '0.88rem' }}>
              This will restore Agronex to its initial setup state. This action cannot be undone.
            </p>
          </>
        }
        confirmLabel="Reset all data"
        onConfirm={handleConfirmReset}
        onCancel={() => setShowResetModal(false)}
      />
    </div>
  );
}
