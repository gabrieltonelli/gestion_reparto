import React from 'react';
import ReactDOM from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './styles/theme.css';
import App from './App';

const appName = import.meta.env.VITE_APP_NAME || 'Gestión de Entregas';
const appExtraShort = import.meta.env.VITE_APP_EXTRA_SHORT || '';
document.title = appExtraShort ? `${appName} (${appExtraShort})` : appName;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
