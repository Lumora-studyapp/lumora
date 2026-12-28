import './onboardingProgress.css';

export default function OnboardingProgress({ step, total = 23 }) {
  const fill = 8 + 92 * (step - 1) / (total - 1);
  return <div className="lm-onboarding-progress" role="progressbar" aria-label="Onboarding progress"
    aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-valuetext={`Step ${step} of ${total}`}>
    <span style={{ width: fill + '%' }}/>
  </div>;
}
