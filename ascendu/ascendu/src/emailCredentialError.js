export function emailCredentialError(code) {
  switch (code) {
    case 'auth/invalid-email': return 'Enter a valid email address.';
    case 'auth/user-not-found': return 'This email isn’t registered.';
    case 'auth/wrong-password': return 'That password is incorrect.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials': return 'That email or password isn’t correct.';
    default: return null;
  }
}
