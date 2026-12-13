// Extends app.json. Android map tiles need a Google Maps SDK key (EAS secret
// GOOGLE_MAPS_ANDROID_API_KEY); iOS uses Apple Maps and needs no key.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    config: {
      ...(config.android?.config ?? {}),
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' },
    },
  },
});
