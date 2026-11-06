/** Designed empty state (docs/design/components.md#empty-state): glyph, title, one line of guidance. */
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  detail: string;
}

export function EmptyState({ icon, title, detail }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon" aria-hidden="true">{icon}</div>
      <p className="empty-state__title">{title}</p>
      <p className="empty-state__detail">{detail}</p>
    </div>
  );
}
