import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deorum.bizumme',
  appName: 'BizumMe',
  webDir: 'www',
  plugins: {
    SystemBars: {
      // Márgenes seguros como variables CSS. El color de los iconos de la
      // barra de estado lo pone ThemeService según el tema claro u oscuro.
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
