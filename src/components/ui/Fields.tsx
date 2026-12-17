import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';

const INPUT =
  'h-7 w-full min-w-0 rounded-md border border-line bg-panel-raised px-2 text-xs text-fg outline-none ' +
  'hover:border-line-strong focus:border-accent';

/** Parses user input; accepts a comma as decimal separator. Returns null for anything invalid. */
export function parseNumberInput(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface FieldProps {
  label: string;
  testId?: string;
}

/**
 * Text / number inputs that keep a local draft while focused and commit on Enter or blur.
 * Escape and invalid input restore the current value. `onCommit` may throw to reject a value.
 */
function useDraft(current: string, commit: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const skipBlur = useRef(false);

  const apply = () => {
    if (draft === null) return;
    if (draft !== current) {
      try {
        commit(draft);
      } catch {
        // Rejected (validation): fall back to the stored value.
      }
    }
    setDraft(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      apply();
    } else if (e.key === 'Escape') {
      skipBlur.current = true;
      setDraft(null);
      e.currentTarget.blur();
    }
  };

  const onBlur = () => {
    if (skipBlur.current) skipBlur.current = false;
    else apply();
  };

  return { value: draft ?? current, onChange: setDraft, onKeyDown, onBlur };
}

export function NumberField({ label, testId, value, onCommit }: FieldProps & { value: number; onCommit: (value: number) => void }) {
  const draft = useDraft(formatNumber(value, 6), (text) => {
    const parsed = parseNumberInput(text);
    if (parsed === null) throw new Error('invalid number');
    onCommit(parsed);
  });
  return (
    <label className="flex min-w-0 items-center gap-1.5">
      <span className="w-4 shrink-0 text-[11px] text-fg-subtle">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        data-testid={testId}
        className={`${INPUT} font-mono tabular-nums`}
        value={draft.value}
        onChange={(e) => draft.onChange(e.target.value)}
        onKeyDown={draft.onKeyDown}
        onBlur={draft.onBlur}
      />
    </label>
  );
}

export function TextField({
  label,
  testId,
  value,
  onCommit,
  allowEmpty = false,
  placeholder,
  list,
}: FieldProps & { value: string; onCommit: (value: string) => void; allowEmpty?: boolean; placeholder?: string; list?: string }) {
  const draft = useDraft(value, (text) => {
    if (text.trim() === '' && !allowEmpty) throw new Error('empty');
    onCommit(text.trim());
  });
  return (
    <input
      type="text"
      aria-label={label}
      data-testid={testId}
      placeholder={placeholder}
      list={list}
      className={INPUT}
      value={draft.value}
      onChange={(e) => draft.onChange(e.target.value)}
      onKeyDown={draft.onKeyDown}
      onBlur={draft.onBlur}
    />
  );
}

/**
 * Multi-line text that commits on blur (Enter makes a new line; Ctrl+Enter commits, Escape
 * restores the stored text).
 */
export function TextAreaField({
  label,
  testId,
  value,
  onCommit,
  rows = 5,
}: FieldProps & { value: string; onCommit: (value: string) => void; rows?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const skipBlur = useRef(false);
  const apply = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <textarea
      aria-label={label}
      data-testid={testId}
      rows={rows}
      className={`${INPUT} h-auto resize-y py-1.5 leading-relaxed`}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          apply();
        } else if (e.key === 'Escape') {
          skipBlur.current = true;
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        if (skipBlur.current) skipBlur.current = false;
        else apply();
      }}
    />
  );
}

/** Row of color swatches (presets) next to the free color picker. */
export function SwatchField({
  label,
  value,
  colors,
  onCommit,
}: {
  label: string;
  value: string;
  colors: readonly string[];
  onCommit: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label={label} className="flex flex-wrap gap-1">
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            aria-pressed={color.toLowerCase() === value.toLowerCase()}
            title={color}
            onClick={() => onCommit(color)}
            className="h-5 w-5 rounded-full border border-line aria-pressed:ring-2 aria-pressed:ring-accent"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <ColorField label={label} value={value} onCommit={onCommit} />
    </div>
  );
}

/**
 * Color input that commits once when the picker is closed (native `change`), not on every
 * intermediate `input` event, so one color pick is one undo step.
 */
export function ColorField({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onChange = () => {
      setPreview(null);
      commitRef.current(element.value);
    };
    element.addEventListener('change', onChange);
    return () => element.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="flex items-center gap-2">
      <input
        ref={ref}
        type="color"
        aria-label={label}
        value={preview ?? value}
        onChange={(e) => setPreview(e.target.value)}
        className="h-7 w-9 cursor-pointer rounded-md border border-line bg-panel-raised p-0.5"
      />
      <span className="font-mono text-xs text-fg-muted uppercase">{preview ?? value}</span>
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  testId,
  value,
  options,
  onChange,
}: FieldProps & { value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <select
      aria-label={label}
      data-testid={testId}
      value={value}
      onChange={(e) => {
        const option = options.find((o) => o.value === e.target.value);
        if (option) onChange(option.value);
      }}
      className={`${INPUT} px-1.5`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Label + content row inside the properties panel. */
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
      <span className="truncate text-[11px] text-fg-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
