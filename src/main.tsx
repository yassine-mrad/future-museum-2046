import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/big-shoulders-display/wght';
import '@fontsource-variable/literata/wght';
import './styles.css';
import { createRuntime } from './app/runtime';
import { RuntimeProvider } from './app/context';
import { App } from './App';
import { applyLocaleToDocument } from './i18n';
import { installTestHooks } from './app/test-hooks';

applyLocaleToDocument();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Registered when the browser is idle so precaching never competes with the first render.
  const register = () => navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('[sw]', e));
  window.addEventListener('load', () => ('requestIdleCallback' in window ? requestIdleCallback(register, { timeout: 8000 }) : setTimeout(register, 3000)));
}

const rootEl = document.getElementById('root')!;

createRuntime()
  .then((runtime) => {
    if (import.meta.env.VITE_E2E === '1') installTestHooks(runtime);
    createRoot(rootEl).render(
      <StrictMode>
        <RuntimeProvider value={runtime}>
          <App />
        </RuntimeProvider>
      </StrictMode>,
    );
  })
  .catch((e) => {
    console.error(e);
    rootEl.textContent =
      'Le musée n’a pas pu ouvrir sa base de données locale (IndexedDB). En navigation privée ou si le stockage est désactivé, autorisez le stockage du site puis rechargez la page.';
  });
