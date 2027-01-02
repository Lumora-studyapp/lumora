import { randomUUID } from 'node:crypto';
import communityBoard from "../functions/communityBoard.cjs";
import globalBoard from '../functions/globalBoard.cjs';
import { eligibilityForAgeInput } from '../functions/accountEligibility.cjs';

export class AccountError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const { createGlobalBoard, TERMS_VERSION } = globalBoard;
const boardActions = new Set(['acceptCommunityTerms', 'getLaunchGlobalBoard', 'setLaunchGlobalRanking',
  'getLaunchFriends', 'getLaunchFriendBoard', 'respondLaunchFriendRequest', 'sendLaunchFriendRequest', 'getLaunchGroups', 'getLaunchGroupBoard', 'updateLaunchGroup', 'launchUserSafety',
  'sendStudyEncouragement', 'getStudyEncouragement', 'updateStudyEncouragement']);

class BoardError extends AccountError {
  constructor(code, message, details) {
    super({ 'invalid-argument': 400, 'unavailable': 503, 'not-found': 404, 'already-exists': 409, 'permission-denied': 403, 'failed-precondition': 409 }[code] ?? 503, message);
    this.details = details;
  }
}

function resolveBoard(db, uid, action, data) {
  async function identify(_request, community, reader) {
    const read = ref => reader ? reader.get(ref) : ref.get();
    const [lock, snapshot, mapping] = await Promise.all([
      read(db.collection('accountDeletionLocks').doc(uid)),
      read(db.collection('launch_accounts').doc(uid)),
      read(db.collection('usernames').where('uid', '==', uid).limit(2)),
    ]);
    const account = snapshot.data();
    const username = mapping.docs[0]?.id;
    if (lock.exists || !account?.eligible || !username || mapping.size !== 1 ||
        (account.username && account.username !== username)) {
      throw new AccountError(403, 'Complete your account setup first.');
    }
    if (community && account.communitySuspended) throw new AccountError(403, 'Community access is suspended.');
    if (community && account.termsVersion !== TERMS_VERSION) throw new AccountError(409, 'Accept the Lumora community rules first.');
    return { uid, username, account };
  }

  const handler = createGlobalBoard(db, BoardError, identify)[action] ?? communityBoard.createCommunityBoard(db, BoardError, identify)[action];
  const hasOperation = action === 'launchUserSafety' || action === 'updateLaunchGroup';
  return handler({ data: hasOperation ? {...data, action:data.operation} : data });
}

export async function resolveAccount(db, identity, input) {
  const { uid, email } = identity;
  const action = input?.action;
  if (boardActions.has(action)) return resolveBoard(db, uid, action, input);
  if (!['status', 'confirmAge', 'claimUsername', 'analyticsConsent'].includes(action)) throw new AccountError(400, 'Unknown account action.');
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
      const project = input.analyticsOptIn;
      if (eligibility.adsAdultEligible && state.get('adsAdultEligible') !== false &&
          ['production','development'].includes(project) && !state.get('analytics')?.[project]) {
        tx.set(account,{analytics:{[project]:{enabled:true,id:'lumora_'+randomUUID(),updatedAt:Date.now()}}},{merge:true});
      }
      tx.set(account, { eligible: true, ...(typeof state.get('adsAdultEligible') === 'boolean' ? {} : {
        adsAdultEligible: eligibility.adsAdultEligible, adsAgeCheckedAt: Date.now(),
      }) }, { merge: true });
      return { ok: true };
    }
    if (state.get('eligible') !== true) {
      if (action === 'status') return { ok: true, eligible: false };
      throw new AccountError(403, 'Complete the eligibility check first.');
    }
    if (action === 'analyticsConsent') {
      const {environment,enabled} = input;
      if (!['production','development'].includes(environment) || typeof enabled !== 'boolean') {
        throw new AccountError(400,'Invalid analytics choice.');
      }
      if (enabled && state.get('adsAdultEligible') !== true) throw new AccountError(403,'Unavailable for this account.');
      const previous = state.get('analytics')?.[environment];
      if (previous?.enabled !== enabled) {
        const choice = {enabled,updatedAt:Date.now()};
        if (enabled || previous?.id) choice.id = previous?.id || 'lumora_' + randomUUID();
        tx.set(account,{analytics:{[environment]:choice}},{merge:true});
      }
      return {ok:true};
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
