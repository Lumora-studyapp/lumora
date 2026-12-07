export function isAuthProviderLinked(providerData,providerId){
  return Array.isArray(providerData)&&providerData.some(provider=>provider?.providerId===providerId);
}

export function providerLinkCollisionMessage(providerName,errorCode){
  const code=String(errorCode||"");
  if(code.includes("credential-already-in-use")||code.includes("account-exists-with-different-credential")){
    return providerName==="email"
      ? "That email is already attached to another Lumora account. Sign in to that account instead or contact support to merge the accounts."
      : `That ${providerName} account is already attached to another Lumora sign-in. Contact support to merge the accounts.`;
  }
  if(providerName==="email"&&code.includes("email-already-in-use")){
    return "That email is already attached to another Lumora account. Sign in to that account instead or contact support to merge the accounts.";
  }
  return "";
}
