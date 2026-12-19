import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import { App } from './ui/App.tsx';
import './ui/rack.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
