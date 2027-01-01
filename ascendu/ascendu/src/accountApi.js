import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { nativeAccountOrigin } from './publicOrigin.js';

export async function accountRequest(user, action, data = {}, endpoint = 'account') {
  if (!user) throw new Error('Sign in to continue.');
  const token = await user.getIdToken();
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type':'application/json' };
  const { action:operation, ...properties } = data;
  const payload = { ...properties, action, ...(operation !== undefined ? {operation} : {}) };
  let result;
  let status;
  if (Capacitor.isNativePlatform()) {
    // Bundled pages run on capacitor://localhost. Use the configured Lumora API for this endpoint.
    const origin = nativeAccountOrigin(endpoint);
    if (!origin) throw new Error('This app build has an invalid Lumora service address.');
    const response = await CapacitorHttp.post({
      url: origin + '/api/' + endpoint,
      headers, data: payload, connectTimeout: 10000, readTimeout: 20000,
      disableRedirects: true, responseType: 'json',
    }).catch(cause => { throw Object.assign(new Error("Could not reach Lumora.", {cause}), {transportFailure:true}); });
    status = response.status;
    result = response.data;
  } else {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch('/api/' + endpoint, {
        method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal,
      });
      status = response.status;
      if (response.headers.get('Content-Type')?.includes('application/json')) result = await response.json();
    } catch (cause) {
      if (controller.signal.aborted || cause instanceof TypeError) {
        const message = controller.signal.aborted
          ? 'The account service took too long to respond. Please try again.'
          : 'Could not connect to Lumora. Check your connection and try again.';
        throw Object.assign(new Error(message, {cause}), {transportFailure:true});
      }
      throw cause;
    } finally { clearTimeout(timeout); }
  }
  if (status < 200 || status >= 300 || result?.ok !== true) throw Object.assign(new Error(result?.error || 'Lumora could not reach the account service. Please try again.'), {accountResponse:true,status,details:result?.details});
  if (endpoint === 'account' && action === 'status' && (typeof result.eligible !== 'boolean' ||
      (result.eligible && result.username !== null && typeof result.username !== 'string'))) throw Object.assign(new Error('Lumora returned an incomplete account record.'), {accountResponse:true,status});
  return result;
}
