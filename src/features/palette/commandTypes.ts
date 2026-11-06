export interface Command {
  id: string;
  group: string;
  label: string;
  /** Accelerator as macOS glyphs, e.g. "⇧⌘N"; '' when none. */
  kbd: string;
  run(): void | Promise<void>;
  disabled?(): boolean;
  checked?(): boolean;
  dynamicLabel?(): string;
}

export type Behavior = Pick<Command, 'run' | 'disabled' | 'checked' | 'dynamicLabel'>;
export type Behaviors = Record<string, Behavior>;
