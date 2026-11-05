import { useEffect, useState } from 'react';
import { AppShell } from './features/shell/AppShell';

// Temporary shell host. Task 10 replaces this with the real feature tree.
const DEFAULT_SIDE_WIDTH = 220;
const DEFAULT_LIST_WIDTH = 300;

export function App() {
  const [sideW, setSideW] = useState(DEFAULT_SIDE_WIDTH);
  const [listW, setListW] = useState(DEFAULT_LIST_WIDTH);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [listOpen, setListOpen] = useState(true);

  useEffect(() => {
    document.documentElement.dataset.theme = 'dark';
  }, []);

  return (
    <AppShell
      sidebar={<Placeholder label="Sidebar" onToggle={() => setSidebarOpen(false)} />}
      list={<Placeholder label="Library" onToggle={() => setListOpen(false)} />}
      main={
        <Placeholder
          label="Editor"
          onToggle={() => {
            setSidebarOpen(true);
            setListOpen(true);
          }}
        />
      }
      sidebarOpen={sidebarOpen}
      listOpen={listOpen}
      sideW={sideW}
      listW={listW}
      onResizeSide={setSideW}
      onResizeList={setListW}
    />
  );
}

interface PlaceholderProps {
  label: string;
  onToggle(): void;
}

function Placeholder({ label, onToggle }: PlaceholderProps) {
  return (
    <div style={{ padding: 16, color: 'var(--muted)' }}>
      <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{label}</div>
      <button type="button" onClick={onToggle} style={{ marginTop: 8, color: 'var(--accent)' }}>
        Toggle
      </button>
    </div>
  );
}
