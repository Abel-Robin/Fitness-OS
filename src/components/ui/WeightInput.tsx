import { useEffect, useRef, useState } from 'react';
import { displayWeight, toKg, cn } from '@/lib/utils';
import type { WeightUnit } from '@/lib/types';

export function WeightInput({
  valueKg,
  onChangeKg,
  unit,
  className,
  disabled,
  placeholder = '0',
  ariaLabel,
}: {
  valueKg: number;
  onChangeKg: (kg: number) => void;
  unit: WeightUnit;
  className?: string;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const shown = Math.round(displayWeight(valueKg, unit) * 10) / 10;
  const [text, setText] = useState(() => (valueKg ? String(shown) : ''));
  const focused = useRef(false);

  useEffect(() => {
    if (focused.current) return;
    const current = Number(text);
    if (!Number.isFinite(current) || Math.abs(current - shown) > 0.001) {
      setText(valueKg ? String(shown) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, unit]);

  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      className={cn('field px-2 py-1.5 text-center font-mono text-sm', className)}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false;
        setText(valueKg ? String(Math.round(displayWeight(valueKg, unit) * 10) / 10) : '');
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value === '') onChangeKg(0);
        else if (Number.isFinite(n) && n >= 0) onChangeKg(toKg(n, unit));
      }}
    />
  );
}
