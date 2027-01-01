import { ChevronDown } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { Select } from "./Select";
import { tv } from "./tv";

/*
 * A sheet's settings, one row each: the setting's name on the left, its
 * control on the right (a switch, a stepper, or a list behind a face), a
 * hairline between one row and the next. No card, no headings: each row
 * names itself, and a note under a name says only what the control cannot.
 * The chart's Layers, Settings and the spot page's Model and rows are drawn
 * with it. A list of named things with a value, in a card on a page, is
 * `Rows` instead.
 */
export const settingRowsStyles = tv({
  slots: {
    list: "grid",
    row: [
      "flex min-h-11.5 items-center justify-between gap-3 py-2 max-slim:gap-1",
      "font-body text-body leading-tight font-medium text-ink",
      "not-first:border-t not-first:border-line",
    ],
    words: "grid min-w-0 gap-0.5",
    note: "text-body leading-normal font-normal text-ink-muted",
    // What is chosen, in words, with a chevron: the face of its list.
    value:
      "inline-flex items-center gap-1 font-normal whitespace-nowrap text-ink-2",
  },
});

export type SettingRowsProps = HTMLAttributes<HTMLDivElement>;

/** The rows, one after another. */
export function SettingRows({ className, ...props }: SettingRowsProps) {
  return <div {...props} className={settingRowsStyles().list({ className })} />;
}

export type SettingRowProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  /** The setting's name, on the left. */
  name: ReactNode;
  /** A line under the name, only where it says something. */
  note?: ReactNode;
  /** A hook on the note, for the specs. */
  noteProps?: HTMLAttributes<HTMLSpanElement> &
    Record<`data-${string}`, unknown>;
  /** The control, on the right. */
  children: ReactNode;
};

/** One setting: its name, a note under it where there is one, its control. */
export function SettingRow({
  name,
  note,
  noteProps,
  children,
  className,
  ...props
}: SettingRowProps) {
  const s = settingRowsStyles();
  return (
    <div {...props} className={s.row({ className })}>
      <div className={s.words()}>
        <span>{name}</span>
        {note && (
          <span {...noteProps} className={s.note()}>
            {note}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

export interface SettingChoiceProps<T extends string> {
  /** The setting's name, for a screen reader. */
  name: string;
  value: T;
  /** Every answer by name, in the order the list shows them. */
  names: Record<T, string>;
  /** An answer drawn as its own lettering once chosen; the list keeps the name. */
  faces?: Partial<Record<T, ReactNode>>;
  onChange: (value: T) => void;
  /** Hooks for the specs, on the select. */
  [data: `data-${string}`]: unknown;
}

/**
 * A choice from a few, at a row's right: what is chosen in words, a chevron
 * after it, and the platform's own list behind them (`Select`'s `face`).
 */
export function SettingChoice<T extends string>({
  name,
  value,
  names,
  faces,
  onChange,
  ...data
}: SettingChoiceProps<T>) {
  const s = settingRowsStyles();
  return (
    <Select
      {...data}
      aria-label={name}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      face={
        <span className={s.value()} data-choice-value>
          {faces?.[value] ?? names[value]}
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </span>
      }
    >
      {(Object.keys(names) as T[]).map((id) => (
        <option key={id} value={id}>
          {names[id]}
        </option>
      ))}
    </Select>
  );
}
