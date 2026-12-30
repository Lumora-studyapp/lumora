// No database lookup, answer validation, password update, or token issuance.
function retiredRecovery(HttpsError) {
  return async () => {
    throw new HttpsError("failed-precondition", "Security-question recovery has been retired. Use an email password-reset link or your linked Google or Apple sign-in. Contact Lumora support if you cannot access your account email.");
  };
}
module.exports = { retiredRecovery };
