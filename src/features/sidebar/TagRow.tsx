import { useLibrary } from '../../stores/library';
import { SideRow } from './SideRow';

export interface TagRowProps {
  tag: string;
  count: number;
  active: boolean;
}

export function TagRow({ tag, count, active }: TagRowProps) {
  const setCwd = useLibrary((s) => s.setCwd);
  return (
    <SideRow
      name={tag}
      icon={<span className="side-row__hash" aria-hidden="true">#</span>}
      count={count}
      active={active}
      onSelect={() => setCwd(`tag:${tag}`)}
    />
  );
}
