import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { UpdatePrompt } from '@/app/UpdatePrompt';
import '@/styles/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing <div id="root"> in index.html');

createRoot(rootElement).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>,
);
