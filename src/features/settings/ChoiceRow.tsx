// A setting with a few named choices. On the Mac: the label and a segmented
// control. In the phone's Settings sheet (iOS Settings): a row with the label,
// the current choice and a chevron, which opens a page listing the choices with
// a checkmark beside the chosen one.
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Segmented, type SegmentedOption } from '../shared/Segmented';
import { CheckIcon, ChevronRightIcon } from '../shared/icons';
import { useLayoutMode } from '../shell/stack';
import { choiceRowId, usePrefsPages } from './prefsPages';

export interface ChoiceRowProps<T extends string> {
  /** Unique within the sheet. */
  id: string;
  label: string;
  /** An explanation under the label. */
  sub?: ReactNode;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange(value: T): void;
}

function RowText({ label, sub }: { label: string; sub?: ReactNode }) {
  if (!sub) return <span className="prefs__label">{label}</span>;
  return (
    <span className="prefs__text">
      <span>{label}</span>
      <span className="prefs__sub">{sub}</span>
    </span>
  );
}

function ChoicePage<T extends string>({ label, value, options, onChange }: ChoiceRowProps<T>) {
  return (
    <section className="prefs__section">
      <div role="radiogroup" aria-label={label} className="prefs__group">
        {options.map((o) => {
          const isOn = o.value === value;
          return (
            <button key={o.value} type="button" role="radio" aria-checked={isOn} className="prefs__row prefs__option"
              onClick={() => onChange(o.value)}>
              <span className="prefs__label">{o.label}</span>
              {isOn && <CheckIcon className="prefs__check" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function ChoiceRow<T extends string>(props: ChoiceRowProps<T>) {
  const { id, label, sub, value, options, onChange } = props;
  const pages = usePrefsPages();
  const isStack = useLayoutMode() === 'stack';
  if (!isStack || !pages) {
    return (
      <div className="prefs__row">
        <RowText label={label} sub={sub} />
        <Segmented label={label} value={value} options={options} onChange={onChange} />
      </div>
    );
  }
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <>
      <button type="button" id={choiceRowId(id)} className="prefs__row prefs__choice" onClick={() => pages.open(id, label)}>
        <RowText label={label} sub={sub} />
        <span className="prefs__choice-value">{current}</span>
        <ChevronRightIcon className="prefs__chevron" />
      </button>
      {pages.openId === id && pages.slot && createPortal(<ChoicePage {...props} />, pages.slot)}
    </>
  );
}
