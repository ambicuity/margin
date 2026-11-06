/** Bottom-centre status pill for `useView.toast`; fades out when cleared. */
import { useEffect, useState } from 'react';
import { useView } from '../../stores/view';
import './toast.css';

export function Toast() {
  const toast = useView((s) => s.toast);
  const [shown, setShown] = useState(toast);
  useEffect(() => {
    if (toast) setShown(toast);
  }, [toast]);
  return (
    <div role="status" aria-live="polite" className={toast ? 'toast toast--on' : 'toast'}>
      {toast || shown}
    </div>
  );
}
