const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Permite conexiones HTTP (ej. http://192.168.1.x:4000 en la red Wi-Fi local de la tienda)
 * ademas de HTTPS cuando la app corre compilada como APK en Android 9+.
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (config) => {
    const app = config.modResults.manifest.application?.[0];
    if (app) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return config;
  });
};
