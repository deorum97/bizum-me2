import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deorum.bizumme',
  appName: 'BizumMe',
  webDir: 'www',
  plugins: {
    Camera: {
      promptLabelHeader: 'Permisos de fotos',
      promptLabelPhoto: 'Elegir de galeria',
      promptLabelPicture: 'Tomar foto',
    },
  },
};

export default config;
