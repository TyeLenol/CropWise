import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import './styles.css';
import './charts.css';
import './desktop.css';
import './wide.css';
import './polish.css';
import './pages.css';
import './states.css';
import './spacing.css';
import './contrast.css';
import './dataSaver';
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

// Production shell may load offline, but NASA and farming APIs are NEVER cached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {navigator.serviceWorker.register('/service-worker.js', {scope:'/'}).catch(() => {});});
}
