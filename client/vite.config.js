import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_DEV_SERVER_PROXY_TARGET || 'http://localhost:4000';
  const appName = env.VITE_APP_NAME || 'Gestión de Entregas';
  const appExtraShort = env.VITE_APP_EXTRA_SHORT || '';
  const appSlogan =
    env.VITE_APP_SLOGAN || 'Administración de rutas, recorridos y despacho de servicios a domicilio';
  const appTitle = appExtraShort ? `${appName} (${appExtraShort})` : appName;
  const appDescription = `${appTitle} - ${appSlogan}`;

  const htmlEnvTitlePlugin = {
    name: 'html-env-title',
    transformIndexHtml(html) {
      return html
        .replace(/%APP_TITLE%/g, appTitle)
        .replace(/%APP_DESCRIPTION%/g, appDescription);
    },
  };

  return {
    plugins: [react(), htmlEnvTitlePlugin],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
