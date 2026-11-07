// The phone layout's back button (iOS navigation bar): a chevron and the name
// of the screen it returns to, e.g. "‹ Margin".

import { t } from '../../i18n';
import { ChevronLeftIcon } from '../shared/icons';

interface BackButtonProps {
  /** The screen it goes back to. */
  to: string;
  onPress(): void;
}

export function BackButton({ to, onPress }: BackButtonProps) {
  return (
    <button type="button" className="stack-back" aria-label={t('Back to {name}', { name: to })} onClick={onPress}>
      <ChevronLeftIcon />
      <span className="stack-back__label">{to}</span>
    </button>
  );
}
