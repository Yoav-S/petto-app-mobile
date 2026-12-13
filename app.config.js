// Extends app.json. Android map tiles need a Google Maps SDK key
// (GOOGLE_MAPS_ANDROID_API_KEY in .env / EAS). iOS uses Apple Maps.
const fs = require('fs');
const path = require('path');

function loadDotEnv() {
  try {
    const file = path.join(__dirname, '.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 1) continue;
      const name = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[name] == null || process.env[name] === '') {
        process.env[name] = value;
      }
    }
  } catch {
    // Local .env is optional; EAS injects the same name at build time.
  }
}

loadDotEnv();

const androidMapsKey = (process.env.GOOGLE_MAPS_ANDROID_API_KEY || '').trim();

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    config: {
      ...(config.android?.config ?? {}),
      // Baked into AndroidManifest at prebuild/build. Empty → native crash on MapView.
      googleMaps: { apiKey: androidMapsKey || 'MISSING_GOOGLE_MAPS_ANDROID_API_KEY' },
    },
  },
});
