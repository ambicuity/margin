export interface CtxItem {
  label: string;
  kbd?: string;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** What choosing the row does; a row with a `submenu` opens it instead. */
  run?(): void | Promise<void>;
  submenu?: CtxEntry[];
}

export interface CtxSep {
  sep: true;
}

export type CtxEntry = CtxItem | CtxSep;

export const SEP: CtxSep = { sep: true };

export const isSep = (entry: CtxEntry): entry is CtxSep => 'sep' in entry;
