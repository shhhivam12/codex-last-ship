import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { createRoot } from 'react-dom/client';
import '@fontsource/b612/400.css';
import '@fontsource/b612/700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';
import { App } from './App.jsx';

setWorkerUrl(workerUrl);
createRoot(document.getElementById('root')).render(<App />);
