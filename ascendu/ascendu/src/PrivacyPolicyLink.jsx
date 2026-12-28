export const PRIVACY_POLICY_URL = 'https://lumora-study-website.vercel.app/privacy-policy';

export default function PrivacyPolicyLink({ children = 'Privacy policy', ...props }) {
  return <a {...props} href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer">{children}</a>;
}
