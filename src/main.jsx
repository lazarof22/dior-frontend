import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter'; // tipografía de la interfaz
import '@fontsource-variable/playfair-display'; // serif editorial del logotipo DIOR
import App from './App';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
