export const firebaseKeys = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID'
};

export function readLumoraConfig(env) {
  const config = {};
  const invalid = [];
  for (const [field, key] of Object.entries(firebaseKeys)) {
    const value = String(env[key] ?? '').trim();
    if (!value || /^\[sensitive\]$|^\$\{?|^<.*>$/i.test(value)) invalid.push(key);
    config[field] = value;
  }
  if (config.projectId && config.projectId !== 'lumora-c8437') invalid.push(firebaseKeys.projectId);
  if (invalid.length) {
    const error = new Error('Missing or invalid Lumora configuration: ' + [...new Set(invalid)].join(', '));
    error.code = 'lumora/configuration';
    throw error;
  }
  return config;
}
