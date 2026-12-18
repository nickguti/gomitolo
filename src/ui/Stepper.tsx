// Contatore con − e + (pulsanti da 48 dp, tenendo premuto si ripete).

import { useEffect, useRef } from 'react';

interface Props { value: number; min: number; max: number; onChange: (v: number) => void; label?: string }

export function Stepper({ value, min, max, onChange, label }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cur = useRef(value);
  useEffect(() => { cur.current = value; }, [value]);
  const stop = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const press = (d: number) => {
    const step = () => {
      const v = Math.max(min, Math.min(max, cur.current + d));
      cur.current = v;
      onChange(v);
    };
    step();
    stop();
    const rep = (delay: number) => { timer.current = setTimeout(() => { step(); rep(60); }, delay); };
    rep(400);
  };
  const B = (d: number, txt: string) => (
    <button type="button" className="stepper__btn" aria-label={txt}
      onPointerDown={(e) => { e.preventDefault(); press(d); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      disabled={d < 0 ? value <= min : value >= max}>
      {txt}
    </button>
  );
  return (
    <div className="stepper" role="group" aria-label={label}>
      {B(-1, '−')}
      <span className="stepper__value">{value}</span>
      {B(1, '+')}
    </div>
  );
}
