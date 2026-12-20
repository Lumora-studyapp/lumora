import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Firestore } from '@google-cloud/firestore';
import { GoogleAuth, IdentityPoolClient } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/oidc';

const projectId = 'lumora-c8437';
const accountEmail = 'lumora-account-api@lumora-c8437.iam.gserviceaccount.com';
const scopes = ['https://www.googleapis.com/auth/cloud-platform'];
let services;
export async function accountServices() {
  if (services) return services;
  if (process.env.LUMORA_LOCAL_FULL_PREVIEW === '1') {
    if (process.env.VERCEL || process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
        process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
      throw new Error('Full preview requires the local Auth and Firestore emulators');
    }
    const projectId = 'demo-lumora-preview';
    const app = initializeApp({ projectId }, 'lumora-full-preview');
    services = { auth: getAuth(app), db: new Firestore({ projectId }) };
    return services;
  }
  const teamProject = 'prj_e6WAAhVaPnzDk3BVgFEFewPdM8Hx';
  // Routing only. Google's token exchange authenticates the project and deployment.
  let project = process.env.VERCEL_PROJECT_ID;
  if (!project && process.env.VERCEL === '1') {
    const token = await getVercelOidcToken();
    project = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).project_id;
    if (!project) throw new Error('Missing Vercel project identity');
  }
  project ||= teamProject;
  const primary = project === teamProject;
  if (!primary && project !== 'prj_OCFgUbTynzSy02lEytz1GRcATpXG') throw new Error('Unknown Lumora project');
  const team = primary ? 'team_t77213n4st07I8UbGLoVvY8J' : 'team_8TTO88GQ42LjWiwRkMsYJLQ4';
  const provider = primary ? 'lumora-team' : 'lumora';
  const audience = '//iam.googleapis.com/projects/1090532734516/locations/global/workloadIdentityPools/lumora-vercel/providers/' + provider;
  const client = new IdentityPoolClient({
    audience,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + accountEmail + ':generateAccessToken',
    subject_token_supplier: { getSubjectToken: () => getVercelOidcToken({team, project, audience:'https:' + audience}) },
    scopes,
  });
  const google = new GoogleAuth({ projectId, scopes, authClient: client });
  const app = getApps().find(app => app.name === 'lumora-account-api') || initializeApp({ projectId, credential: {
    async getAccessToken() {
      const authClient = await google.getClient();
      const { token } = await authClient.getAccessToken();
      if (!token) throw new Error('Account service credentials are unavailable');
      return { access_token: token, expires_in: Math.max(1, Math.floor(((authClient.credentials.expiry_date || Date.now()+300000) - Date.now())/1000)) };
    }
  } }, 'lumora-account-api');
  services = { auth: getAuth(app), db: new Firestore({ projectId, auth: google }) };
  return services;
}
