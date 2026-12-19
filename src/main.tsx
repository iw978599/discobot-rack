import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import { App } from './ui/App.tsx';
import './ui/rack.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Kept for use with no network. In development it would only hand back old files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error => console.warn('The rack will not open offline:', error));
}
