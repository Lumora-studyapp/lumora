import { eligibilityForAgeInput } from '../functions/accountEligibility.cjs';

export class AccountError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function resolveAccount(db, identity, input) {
  const { uid, email } = identity;
  const action = input?.action;
  if (!['status', 'confirmAge', 'claimUsername'].includes(action)) throw new AccountError(400, 'Unknown account action.');
  const eligibility = action === 'confirmAge' ? eligibilityForAgeInput(input) : null;
  if (eligibility && !eligibility.eligible) throw new AccountError(422, 'This account cannot continue. Contact Lumora support for help.');
  const requested = typeof input.username === 'string' ? input.username.trim().normalize('NFC').toLowerCase() : '';
  if (action === 'claimUsername' && (!/^[a-z0-9_]{2,20}$/.test(requested) || /(?:fuck|shit|bitch|nigg|cunt)/.test(requested))) {
    throw new AccountError(400, 'Choose a username with 2–20 letters, numbers, or underscores.');
  }
  const account = db.collection('launch_accounts').doc(uid);
  const names = db.collection('usernames');
  return db.runTransaction(async tx => {
    const [lock, state] = await tx.getAll(db.collection('accountDeletionLocks').doc(uid), account);
    if (lock.exists) throw new AccountError(403, 'Account deletion is in progress.');
    if (action === 'confirmAge') {
      if (state.get('eligible') === true) return { ok: true };
      tx.set(account, { eligible: true, ...(typeof state.get('adsAdultEligible') === 'boolean' ? {} : {
        adsAdultEligible: eligibility.adsAdultEligible, adsAgeCheckedAt: Date.now(),
      }) }, { merge: true });
      return { ok: true };
    }
    if (state.get('eligible') !== true) {
      if (action === 'status') return { ok: true, eligible: false };
      throw new AccountError(403, 'Complete the eligibility check first.');
    }
    const mappings = await tx.get(names.where('uid', '==', uid).limit(2));
    const username = mappings.docs[0]?.id ?? null;
    if (mappings.size > 1 || (state.get('username') && state.get('username') !== username)) {
      throw new AccountError(409, 'Your profile needs review. Contact Lumora support before changing your username.');
    }
    if (action === 'status') {
      const result = { ok: true, eligible: true, username };
      if (input.includeCommunity === true && username) {
        result.community = {
          termsVersion: state.get('termsVersion') ?? 0,
          communitySuspended: state.get('communitySuspended') === true,
          friendCode: state.get('friendCode') ?? null,
          globalRankingUsername: state.get('globalRankingUsername') ?? null,
        };
      }
      return result;
    }
    if (username) return { ok: true, eligible: true, username, alreadyRegistered: true };
    const ref = names.doc(requested);
    const reserved = await tx.getAll(ref, db.collection('prefs').doc(requested), db.collection('history').doc(requested), db.collection('study_profiles').doc(requested));
    if (reserved.some(doc => doc.exists)) throw new AccountError(409, 'That username is unavailable. Choose another.');
    tx.create(ref, { uid, email: email ?? null, displayName: requested, createdAt: Date.now(), authVersion: 3 });
    tx.set(account, { username: requested, welcomeAvailable: true }, { merge: true });
    return { ok: true, eligible: true, username: requested };
  });
}
