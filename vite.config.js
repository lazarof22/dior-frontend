import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Limita en la compilación a qué servidor puede conectarse la página: solo al backend de VITE_API_URL. El
 * resto de la política (CSP) es fijo y va como cabecera en vercel.json; el navegador aplica las dos.
 */
function connectPolicy(apiUrl) {
  return {
    name: 'dior-connect-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: `connect-src 'self'${apiUrl ? ` ${new URL(apiUrl).origin}` : ''}` },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // Evita publicar por accidente una compilación que usa datos simulados
  if (mode === 'production' && env.VITE_USE_MOCK === 'true') {
    console.warn('\n⚠️  VITE_USE_MOCK=true en una compilación de producción: la app usará datos simulados.\n');
  }
  // En Vercel hay que definir VITE_API_URL; si no, se hornea el valor de desarrollo (localhost) en el build.
  if (mode === 'production' && env.VITE_USE_MOCK !== 'true' && /localhost|127\.0\.0\.1/.test(env.VITE_API_URL ?? 'localhost')) {
    console.warn('\n⚠️  VITE_API_URL apunta a localhost en una compilación de producción. Define la URL real del backend (Vercel → Settings → Environment Variables).\n');
  }

  return {
    plugins: [react(), connectPolicy(env.VITE_USE_MOCK === 'true' ? null : env.VITE_API_URL || 'http://localhost:3000')],
    resolve: {
      // import Algo from '@/components/...'  →  src/components/...
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: { port: 5173, open: true },
    preview: { port: 4173 },
    // npm test: siempre contra el contrato real, sin depender de los archivos de entorno
    test: {
      environment: 'jsdom',
      setupFiles: './tests/setup.js',
      include: ['tests/**/*.test.{js,jsx}'],
      testTimeout: 15_000, // escriben como un usuario, letra por letra: con la máquina ocupada pasan de los 5 s
      env: { VITE_USE_MOCK: 'false', VITE_API_URL: 'http://localhost:3000' },
    },
    build: {
      rolldownOptions: {
        output: {
          // Librerías en archivos aparte: se cachean mejor y ningún archivo supera los 500 kB
          codeSplitting: {
            groups: [
              { name: 'vendor-mui', test: /node_modules[\\/](@mui|@emotion)[\\/]/, priority: 20 },
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/, priority: 10 },
            ],
          },
        },
      },
    },
  };
});
