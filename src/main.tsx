import './styles.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

// The built page already contains the text. During development it does not.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
