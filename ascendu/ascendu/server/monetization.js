import { createHash, randomBytes, verify } from 'node:crypto';
import { AccountError, resolveAccount } from './account.js';
import { isAgeEligible, isAdultForAdvertising } from '../functions/accountEligibility.cjs';

import revenueCat from '../functions/revenueCat.cjs';

export const { PREMIUM_ENTITLEMENT, billingCustomerId, subscriptionAccess, readRevenueCatPremium } = revenueCat;
export const REWARD_COINS = 50;
const LEGACY_REWARD_COINS = 25;
const SSV_SETUP_CLAIM = 'lumora-ssv-verification';
const REWARD_COOLDOWN = 5 * 60_000;
const REWARD_DAILY_LIMIT = 3;
const REWARD_WINDOW = 15 * 60_000;
const CALLBACK_WINDOW = 7 * 24 * 60 * 60_000;
const GOOGLE_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const isUnitId = value => /^ca-app-pub-\d{16}\/\d{10}$/.test(value || '') && !value.startsWith('ca-app-pub-3940256099942544/');
const dayKey = now => new Date(now).toISOString().slice(0, 10);
const hash = value => createHash('sha256').update(value).digest('hex');

export function adultForAds(birthDate, now = new Date()) {
  return isAdultForAdvertising(birthDate, now);
}

function rewardUnit(platform, env) {
  return platform === 'ios' ? env.LUMORA_ADMOB_IOS_REWARDED_UNIT_ID : platform === 'android' ? env.LUMORA_ADMOB_ANDROID_REWARDED_UNIT_ID : null;
}

function adsEnabled(mode, env) {
  return mode === 'test' ? env.LUMORA_ALLOW_TEST_MONETIZATION === 'true' : env.LUMORA_ENABLE_PRODUCTION_ADS === 'true';
}

// All public actions are authenticated by api/monetization.js. The supplied UID is never read from input.
export async function resolveMonetization(db, identity, input, env = process.env, now = Date.now(), readPremium = readRevenueCatPremium) {
  const {uid} = identity;
  const mode = input.mode === 'test' ? 'test' : 'production';
  const account = await resolveAccount(db, identity, {action:'status'});
  if (!account.eligible || !account.username) throw new AccountError(403, 'Finish your account setup first.');
  const accountRef = db.collection('launch_accounts').doc(uid);
  if (input.action === 'confirmAdvertisingAge') {
    if (!isAgeEligible(input.birthDate, new Date(now))) throw new AccountError(422, 'Date of birth could not be verified.');
    const adult = adultForAds(input.birthDate, new Date(now));
    return db.runTransaction(async tx => {
      const [state, lock] = await tx.getAll(accountRef, db.collection('accountDeletionLocks').doc(uid));
      if (lock.exists || state.get('eligible') !== true) throw new AccountError(403, 'Account unavailable.');
      // Keep the first result for a year; do not prompt minors to change their answer.
      if (typeof state.get('adsAdultEligible') === 'boolean' && now - (state.get('adsAgeCheckedAt') || 0) < 365 * 24 * 60 * 60_000) {
        return {ok:true, adult:state.get('adsAdultEligible')};
      }
      tx.set(accountRef, {adsAdultEligible:adult, adsAgeCheckedAt:now}, {merge:true});
      return {ok:true, adult};
    });
  }
  if (input.action === 'status') {
    const state = await accountRef.get();
    const premium = await readPremium(uid, mode, env).catch(() => null);
    const adult = state.get('adsAdultEligible');
    const canRecheck = adult === false && now - (state.get('adsAgeCheckedAt') || 0) >= 365 * 24 * 60 * 60_000;
    return {ok:true, mode, premium, adult:canRecheck ? null : adult ?? null,
      adsEnabled:adsEnabled(mode, env), purchasesEnabled:mode === 'test' ? env.LUMORA_ALLOW_TEST_MONETIZATION === 'true' : env.LUMORA_ENABLE_PRODUCTION_PAYMENTS === 'true'};
  }
  if (input.action === 'rewardStatus') {
    if (mode !== 'production' || !/^[a-f0-9]{48}$/.test(input.claimId || '')) throw new AccountError(400, 'Invalid reward request.');
    const claim = await db.collection('monetizationRewardRequests').doc(input.claimId).get();
    if (!claim.exists || claim.get('uid') !== uid) throw new AccountError(404, 'Reward request unavailable.');
    const prefs = await db.collection('prefs').doc(account.username).get();
    return {ok:true, credited:claim.get('credited') === true, expired:now > (claim.get('expiresAt') || 0) + CALLBACK_WINDOW,
      coinBalance:Number(prefs.get('coins') || 0)};
  }
  if (input.action !== 'beginReward') throw new AccountError(400, 'Unknown monetization action.');
  const unit = rewardUnit(input.platform, env);
  if (mode !== 'production' || !adsEnabled(mode, env) || !isUnitId(unit)) throw new AccountError(503, 'Rewarded ads are unavailable.');
  const premium = await readPremium(uid, mode, env).catch(() => null);
  if (!premium || premium.active !== false) throw new AccountError(403, 'Rewarded ads are unavailable for this account.');
  const claimId = randomBytes(24).toString('hex');
  const claimRef = db.collection('monetizationRewardRequests').doc(claimId);
  return db.runTransaction(async tx => {
    const [state, lock] = await tx.getAll(accountRef, db.collection('accountDeletionLocks').doc(uid));
    if (lock.exists || state.get('eligible') !== true || state.get('adsAdultEligible') !== true) throw new AccountError(403, 'Rewarded ads are unavailable for this account.');
    const previous = state.get('rewardAdLimit') || {};
    const day = dayKey(now);
    const count = previous.day === day ? previous.count || 0 : 0;
    if (count >= REWARD_DAILY_LIMIT || now - (previous.lastRequestAt || 0) < REWARD_COOLDOWN) throw new AccountError(429, 'Reward limit reached. Try again later.');
    tx.create(claimRef, {uid, unit, createdAt:now, expiresAt:now + REWARD_WINDOW, rewardCoins:REWARD_COINS, credited:false});
    tx.set(accountRef, {rewardAdLimit:{day, count:count+1, lastRequestAt:now}}, {merge:true});
    return {ok:true, claimId, rewardCoins:REWARD_COINS, adUnitId:unit};
  });
}

let cachedGoogleKeys;
async function googleKeys(fetcher, now, refresh = false) {
  if (!refresh && cachedGoogleKeys && cachedGoogleKeys.expiresAt > now) return cachedGoogleKeys.keys;
  const response = await fetcher(GOOGLE_KEYS_URL, {signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Google verification keys unavailable');
  const data = await response.json();
  const keys = new Map(data.keys.map(key => [String(key.keyId), key.pem]));
  cachedGoogleKeys = {keys, expiresAt:now + 60 * 60_000};
  return keys;
}

export async function verifyAdMobCallback(rawUrl, fetcher = fetch, now = Date.now()) {
  const query = rawUrl.slice(rawUrl.indexOf('?') + 1);
  const match = /^(.+)&signature=([A-Za-z0-9_%=-]+)&key_id=(\d+)$/.exec(query);
  if (!match || !rawUrl.includes('?') || query.length > 8192) throw new AccountError(400, 'Invalid reward signature.');
  const [, content, signature, keyId] = match;
  let key = (await googleKeys(fetcher, now)).get(keyId);
  // A newly rotated key may arrive before our cache expires.
  if (!key && cachedGoogleKeys.expiresAt - now < 59 * 60_000) key = (await googleKeys(fetcher, now, true)).get(keyId);
  // Google signs the query content before signature/key_id. Preserve order and decode percent escapes as documented.
  let valid = false;
  try {
    const decodedSignature = decodeURIComponent(signature);
    valid = Boolean(key && /^[A-Za-z0-9_-]+={0,2}$/.test(decodedSignature) &&
      verify('sha256', Buffer.from(decodeURIComponent(content), 'utf8'), key, Buffer.from(decodedSignature, 'base64url')));
  } catch { /* Reject malformed query encodings. */ }
  if (!valid) throw new AccountError(403, 'Invalid reward signature.');
  const params = new URLSearchParams(content);
  for (const name of ['custom_data','ad_unit','transaction_id','reward_amount','reward_item','timestamp']) {
    if (params.getAll(name).length !== 1) throw new AccountError(400, 'Incomplete reward callback.');
  }
  const claimId = params.get('custom_data');
  const transactionId = params.get('transaction_id');
  const timestamp = Number(params.get('timestamp'));
  const rewardCoins = Number(params.get('reward_amount'));
  if ((!/^[a-f0-9]{48}$/.test(claimId) && claimId !== SSV_SETUP_CLAIM) || !transactionId || transactionId.length > 256 ||
    params.get('reward_item') !== 'coins' || ![REWARD_COINS, LEGACY_REWARD_COINS].includes(rewardCoins) ||
    !Number.isSafeInteger(timestamp) || (claimId !== SSV_SETUP_CLAIM && (timestamp > now + 60_000 || now - timestamp > CALLBACK_WINDOW))) throw new AccountError(400, 'Invalid reward callback.');
  return {claimId, transactionId, timestamp, rewardCoins, adUnit:params.get('ad_unit')};
}

export async function creditVerifiedReward(db, event, env = process.env, now = Date.now()) {
  // AdMob requires a verified URL before enabling SSV. Its signed dashboard
  // probe may be acknowledged before ads are enabled and cannot modify a wallet.
  if (event.claimId === SSV_SETUP_CLAIM) {
    const units = [rewardUnit('ios', env), rewardUnit('android', env)].filter(isUnitId);
    if (!units.some(unit => [unit, unit.split('/')[1]].includes(event.adUnit)) || event.rewardCoins !== REWARD_COINS) {
      throw new AccountError(403, 'Reward verification configuration does not match.');
    }
    return {credited:false, verification:true};
  }
  if (!adsEnabled('production', env)) throw new AccountError(503, 'Rewards unavailable.');
  const claimRef = db.collection('monetizationRewardRequests').doc(event.claimId);
  // A globally unique Google transaction ID can be credited only once, even across accounts.
  const receiptRef = db.collection('monetizationRewardReceipts').doc(hash(event.transactionId));
  return db.runTransaction(async tx => {
    const [claim, receipt] = await tx.getAll(claimRef, receiptRef);
    if (receipt.exists) return {credited:false, duplicate:true};
    if (!claim.exists || claim.get('credited') === true) throw new AccountError(403, 'Unknown or redeemed reward.');
    const {uid, unit, createdAt, expiresAt, rewardCoins = LEGACY_REWARD_COINS} = claim.data();
    if (![REWARD_COINS, LEGACY_REWARD_COINS].includes(rewardCoins) || event.rewardCoins !== rewardCoins) {
      throw new AccountError(403, 'Reward amount does not match its request.');
    }
    if (![rewardUnit('ios', env), rewardUnit('android', env)].includes(unit) || !isUnitId(unit) ||
      ![unit, unit.split('/')[1]].includes(event.adUnit) || event.timestamp < createdAt - 60_000 || event.timestamp > expiresAt) throw new AccountError(403, 'Reward does not match its request.');
    const [account, lock, mapping] = await Promise.all([
      tx.get(db.collection('launch_accounts').doc(uid)), tx.get(db.collection('accountDeletionLocks').doc(uid)),
      tx.get(db.collection('usernames').where('uid','==',uid).limit(2)),
    ]);
    if (lock.exists || account.get('eligible') !== true || account.get('adsAdultEligible') !== true || mapping.size !== 1) throw new AccountError(403, 'Account unavailable.');
    const prefsRef = db.collection('prefs').doc(mapping.docs[0].id);
    const prefs = await tx.get(prefsRef);
    if (prefs.get('ownerUid') && prefs.get('ownerUid') !== uid) throw new AccountError(403, 'Account mismatch.');
    const oldCoins = prefs.get('coins');
    const balance = (Number.isSafeInteger(oldCoins) && oldCoins >= 0 ? oldCoins : 0) + rewardCoins;
    tx.set(prefsRef, {coins:balance, ownerUid:uid}, {merge:true});
    tx.create(receiptRef, {creditedAt:now});
    tx.update(claimRef, {credited:true, creditedAt:now});
    return {credited:true};
  });
}
