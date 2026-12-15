import { useId } from 'react';

interface Option<T> {
  value: T;
  label: string;
}

interface BaseProps<T> {
  legend: string;
  /** Hide the legend visually (still read by screen readers). */
  hideLegend?: boolean;
  options: readonly Option<T>[];
  /** Horizontal scrolling row instead of wrapping (filter bars). */
  scroll?: boolean;
  className?: string;
}

const chip =
  'flex min-h-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium whitespace-nowrap select-none has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:text-brand-800 has-focus-visible:ring-2 has-focus-visible:ring-brand-700 has-disabled:cursor-not-allowed has-disabled:opacity-40';

function Fieldset<T>({
  legend,
  hideLegend,
  scroll,
  className = '',
  children,
}: BaseProps<T> & { children: React.ReactNode }) {
  return (
    <fieldset className={className}>
      <legend className={hideLegend ? 'sr-only' : 'mb-2 font-medium'}>{legend}</legend>
      <div
        className={
          scroll
            ? '-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1'
            : 'flex flex-wrap gap-2'
        }
      >
        {children}
      </div>
    </fieldset>
  );
}

/** Pick one: native radio buttons styled as chips (keyboard and screen-reader friendly). */
export function ChoiceChips<T extends string | number>(
  props: BaseProps<T> & { value: T | null; onChange: (value: T) => void },
) {
  const name = useId();
  return (
    <Fieldset {...props}>
      {props.options.map((option) => (
        <label key={String(option.value)} className={chip}>
          <input
            type="radio"
            name={name}
            value={String(option.value)}
            checked={props.value === option.value}
            onChange={() => {
              props.onChange(option.value);
            }}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </Fieldset>
  );
}

/** Pick several: checkboxes styled as chips. */
export function MultiChoiceChips<T extends string>(
  props: BaseProps<T> & { values: readonly T[]; onChange: (values: T[]) => void },
) {
  return (
    <Fieldset {...props}>
      {props.options.map((option) => {
        const checked = props.values.includes(option.value);
        return (
          <label key={option.value} className={chip}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => {
                props.onChange(
                  checked
                    ? props.values.filter((value) => value !== option.value)
                    : [...props.values, option.value],
                );
              }}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </Fieldset>
  );
}
