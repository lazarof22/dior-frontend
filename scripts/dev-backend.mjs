// Arranca el panel conectado al backend real de DIOR, sin depender de los archivos de entorno.
//
//   npm run dev:backend                     -> http://localhost:3000
//   VITE_API_URL=https://mi-api npm run dev:backend
//
// Las variables del proceso tienen prioridad sobre los archivos de entorno de Vite, así que esto
// funciona igual aunque el archivo de entorno local tenga el modo demo activado.
import { spawn } from 'node:child_process';

const windows = process.platform === 'win32';

const child = spawn(windows ? 'npx.cmd' : 'npx', ['vite', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: windows,
  env: {
    ...process.env,
    VITE_USE_MOCK: 'false',
    VITE_API_URL: process.env.VITE_API_URL || 'http://localhost:3000',
  },
});

child.on('exit', (code) => process.exit(code ?? 0));
