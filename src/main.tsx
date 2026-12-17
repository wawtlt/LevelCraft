import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { initPersistence } from '@/features/persistence/persistenceStore';
import { initI18n } from '@/i18n';
import '@/styles/index.css';

initI18n();

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

// Restore the last project first, so the editor never flashes an empty document.
void initPersistence().finally(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
