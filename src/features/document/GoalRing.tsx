// Progress ring for the word goal, with the prototype's dash arithmetic.

const CIRCUMFERENCE = 34.56;
const DONE_COLOR = 'oklch(0.7 0.15 150)';

export const goalDash = (progress: number): string => `${(CIRCUMFERENCE * progress).toFixed(2)} ${CIRCUMFERENCE}`;

export function GoalRing({ progress }: { progress: number }) {
  const color = progress >= 1 ? DONE_COLOR : 'var(--accent)';
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" className="goal-ring" data-testid="goal-ring" aria-hidden="true">
      <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--line)" strokeWidth="2.2" />
      <circle cx="7" cy="7" r="5.5" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeDasharray={goalDash(progress)} />
    </svg>
  );
}
