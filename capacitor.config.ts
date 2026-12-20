import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deorum.bizumme',
  appName: 'BizumMe',
  webDir: 'www',
  plugins: {
    SystemBars: {
      // Iconos oscuros sobre fondo blanco y márgenes seguros como variables CSS.
      style: 'LIGHT',
      insetsHandling: 'css',
    },
    Keyboard: {
      // El contenido se ajusta al abrir el teclado y no queda tapado.
      resizeOnFullScreen: true,
    },
    Camera: {
      promptLabelHeader: 'Permisos de fotos',
      promptLabelPhoto: 'Elegir de galeria',
      promptLabelPicture: 'Tomar foto',
    },
  },
};

export default config;
