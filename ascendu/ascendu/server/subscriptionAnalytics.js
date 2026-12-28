import { timingSafeEqual } from 'node:crypto';
import revenueCat from '../functions/revenueCat.cjs';

export function authorized(header,secret) {
  if (!secret || secret.length<32 || typeof header!=='string') return false;
  const expected=Buffer.from('Bearer '+secret);
  const received=Buffer.from(header);
  return received.length===expected.length && timingSafeEqual(received,expected);
}

// RevenueCat sends a stable UUID and event time on retries. Reuse both for
// PostHog deduplication. Never update premium access from analytics.
export async function recordSubscription(event,db,env=process.env,send=fetch) {
  const sandbox=event?.environment==='SANDBOX';
  if (!sandbox && (event?.environment!=='PRODUCTION' || env.POSTHOG_ENABLE_PRODUCTION!=='true')) return;
  if (!Array.isArray(event.entitlement_ids) || !event.entitlement_ids.includes(revenueCat.PREMIUM_ENTITLEMENT)) return;
  const mapping={
    INITIAL_PURCHASE:event.period_type==='TRIAL'?'trial_started':'subscription_purchased',
    RENEWAL:event.is_trial_conversion===true?'subscription_purchased':'subscription_renewed',
    CANCELLATION:'subscription_cancelled', EXPIRATION:'subscription_expired',
    UNCANCELLATION:'subscription_resumed',
  };
  if (!Object.hasOwn(mapping,event.type)) return;
  const uid=event.app_user_id?.replace?.(/^lumora-test:/,'');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid||'') || (!sandbox && event.app_user_id!==uid)) return;
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(event.id) ||
      !Number.isSafeInteger(event.event_timestamp_ms) || event.event_timestamp_ms>Date.now()+300000) return;
  const environment=sandbox?'development':'production';
  const key=sandbox?env.POSTHOG_DEV_KEY:env.POSTHOG_PROD_KEY;
  const host=env.POSTHOG_HOST || 'https://us.i.posthog.com';
  if (!key) return;
  if (!/^phc_[a-zA-Z0-9_-]+$/.test(key) || env.POSTHOG_DEV_KEY===env.POSTHOG_PROD_KEY ||
      !['https://us.i.posthog.com','https://eu.i.posthog.com'].includes(host)) throw new Error('Invalid project');
  const [account,lock]=await db.getAll(db.collection('launch_accounts').doc(uid),db.collection('accountDeletionLocks').doc(uid));
  const choice=account.get('analytics')?.[environment];
  if (lock.exists || !account.exists || account.get('eligible')!==true || account.get('adsAdultEligible')!==true ||
      choice?.enabled!==true || !/^lumora_[a-f0-9-]{36}$/.test(choice.id) ||
      !(choice.updatedAt<=event.event_timestamp_ms)) return;
  const platform=event.store==='APP_STORE'?'ios':event.store==='PLAY_STORE'?'android':undefined;
  const response=await send(host+'/i/v0/e/',{
    method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(5000),
    body:JSON.stringify({
      api_key:key,uuid:event.id.toLowerCase(),timestamp:new Date(event.event_timestamp_ms).toISOString(),
      event:mapping[event.type],properties:{distinct_id:choice.id,platform,environment,$geoip_disable:true,
        trial_conversion:event.is_trial_conversion===true,trial:event.period_type==='TRIAL'},
    }),
  });
  if (!response.ok) throw new Error('Ingestion unavailable');
}
