import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.gomitolo.planner',
  appName: 'Gomitolo',
  webDir: 'dist',
  backgroundColor: '#F6F0E8',
  android: {
    // tutto offline: nessun server, l'app è nei file del pacchetto
    allowMixedContent: false,
  },
};

export default config;
