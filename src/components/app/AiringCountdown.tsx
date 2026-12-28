import { useEffect, useState } from "react";
import { formatAiringCountdown } from "@/lib/work-media";

export function AiringCountdown({ at, episode, compact = false, header = false, streamingConfirmed = false }: {
  at: number;
  episode: number;
  compact?: boolean;
  header?: boolean;
  streamingConfirmed?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [at]);
  const countdown = formatAiringCountdown(at, now);
  const date = new Date(at * 1000);
  const chileDate = date.toLocaleString("es-CL", {
    timeZone: "America/Santiago", dateStyle: "medium", timeStyle: "short",
  });
  const episodeLabel = String(episode).padStart(2, "0");
  const time = <time dateTime={date.toISOString()} className="font-mono tabular-nums">{countdown}</time>;

  if (compact) return <p className="truncate text-xs text-primary">Ep. {episodeLabel} · {time}</p>;
  if (header) return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">Emisión Japón · Episodio {episode}</p>
      <p className="text-sm font-semibold text-primary">{time}</p>
      <p className="text-[11px] text-muted-foreground">{chileDate} · Chile</p>
      {!streamingConfirmed ? <p className="text-[11px] text-muted-foreground">Streaming por confirmar</p> : null}
    </div>
  );
  return (
    <div className="space-y-1 rounded-xl border bg-card p-3">
      <p className="font-semibold">Próxima emisión en Japón · Episodio {episodeLabel}</p>
      <p className="text-sm font-semibold text-primary">{time}</p>
      <p className="text-xs text-muted-foreground">{chileDate} (hora de Chile; streaming por confirmar)</p>
    </div>
  );
}
