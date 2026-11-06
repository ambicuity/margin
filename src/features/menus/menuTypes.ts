export interface CtxItem {
  label: string;
  kbd?: string;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  run(): void | Promise<void>;
}

export interface CtxSep {
  sep: true;
}

export type CtxEntry = CtxItem | CtxSep;

export const SEP: CtxSep = { sep: true };

export const isSep = (entry: CtxEntry): entry is CtxSep => 'sep' in entry;
