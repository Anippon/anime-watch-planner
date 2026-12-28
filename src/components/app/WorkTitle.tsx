import { workMediaTitle } from "@/lib/work-media";

export function WorkTitle({
  romaji, english, fallback, className = "", primaryClassName = "font-bold leading-snug",
  secondaryClassName = "truncate text-xs text-muted-foreground",
}: {
  romaji?: string | null | undefined;
  english?: string | null | undefined;
  fallback: string;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
}) {
  const titles = workMediaTitle(romaji, english, fallback);
  return (
    <span className={`block min-w-0 ${className}`.trim()}>
      <span className={`block min-w-0 ${primaryClassName}`.trim()}>{titles.primary}</span>
      {titles.secondary ? <span className={`block min-w-0 ${secondaryClassName}`.trim()}>{titles.secondary}</span> : null}
    </span>
  );
}
