import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export const fmt = (n: number) => n.toLocaleString("es-CL");

export function Cover({ src, title, className }: { src: string | null; title: string; className?: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-xl object-cover", className)} />
  ) : (
    <div aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-xl bg-secondary text-2xl font-bold text-muted-foreground", className)}>
      {title.slice(0, 1)}
    </div>
  );
}

export function Badge({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "warn" | "lime" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold",
        tone === "warn" && "bg-warning/15 text-warning",
        tone === "lime" && "bg-primary/15 text-primary",
        tone === "muted" && "bg-secondary text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function CheckBox({ checked, disabled, label, onToggle }: { checked: boolean; disabled?: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-1 text-xs text-muted-foreground disabled:opacity-40"
    >
      <span className={cn("flex size-9 items-center justify-center rounded-xl border-2", checked ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
        {checked && <Check className="size-5" strokeWidth={3} />}
      </span>
      Visto
    </button>
  );
}

export function Stepper({ label, hint, value, min = 0, max = 20, onChange }: { label: string; hint?: string; value: number; min?: number; max?: number; onChange: (n: number) => void }) {
  const btn = "flex size-10 items-center justify-center rounded-xl bg-secondary text-lg font-bold disabled:opacity-40";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">{label}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" aria-label={`Menos: ${label}`} className={btn} disabled={value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="w-7 text-center text-lg font-bold tabular-nums">{value}</span>
        <button type="button" aria-label={`Más: ${label}`} className={btn} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
