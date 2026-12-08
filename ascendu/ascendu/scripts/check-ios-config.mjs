import { readLumoraConfig } from '../src/firebaseConfig.js';
try {
  readLumoraConfig(process.env);
  console.log('Lumora Firebase build configuration verified.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
