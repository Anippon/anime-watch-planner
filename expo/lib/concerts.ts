// Conciertos oficiales en Chile de artistas japoneses y K-pop. Lógica pura (sin imports nativos).
// La lista se mantiene a mano: cada evento se agrega solo después de leer la página de la
// productora, el recinto, el artista o la ticketera. No hay scraping de redes sociales.

export type ConcertOrigin = "japon" | "kpop";
export type ConcertStatus = "confirmado" | "anunciado" | "cambio" | "cancelado";
export type ConcertFilter = "todos" | "japon" | "kpop" | "proximos";
export type ConcertSourceKind = "productora" | "recinto" | "artista" | "ticketera";
export type ConcertLink = { label: string; url: string };
export type Concert = {
  id: string;
  artist: string;
  tour?: string;
  origin: ConcertOrigin;
  /** Fecha local de Chile, YYYY-MM-DD, tal como la publica la fuente. */
  date: string;
  /** Hora local de Chile, HH:mm; se omite si la fuente no la indica. */
  time?: string;
  city: string;
  venue: string;
  status: ConcertStatus;
  statusNote?: string;
  /** true solo si se presenta el artista oficial (nunca tributos ni covers). */
  officialAct: boolean;
  primary: ConcertLink & { kind: ConcertSourceKind };
  moreSources?: (ConcertLink & { kind: ConcertSourceKind })[];
  tickets?: ConcertLink;
  /** Publicación de una cuenta oficial; solo respaldo, nunca fuente primaria. */
  social?: ConcertLink;
  verifiedOn: string;
};

export const STATUS_LABEL: Record<ConcertStatus, string> = {
  confirmado: "Confirmado",
  anunciado: "Anunciado · venta pendiente",
  cambio: "Cambio de fecha/recinto",
  cancelado: "Cancelado",
};
export const ORIGIN_LABEL: Record<ConcertOrigin, string> = { japon: "Japón", kpop: "K-pop" };
export const SOURCE_KIND_LABEL: Record<ConcertSourceKind, string> = {
  productora: "Productora", recinto: "Recinto", artista: "Artista", ticketera: "Ticketera",
};
export const CONCERT_FILTERS: { id: ConcertFilter; label: string }[] = [
  { id: "todos", label: "Todos" }, { id: "japon", label: "Japón" }, { id: "kpop", label: "K-pop" }, { id: "proximos", label: "Próximos" },
];

const SOCIAL_HOSTS = ["facebook.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "threads.net", "youtube.com", "youtu.be"];
const TRIBUTE = /\b(tributos?|tribute|covers?|homenajes?|sinf[oó]nic[oa] tributo|experience tribute)\b/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function host(url: string): string | null {
  const m = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i.exec(url.trim());
  return m ? m[1].toLowerCase().replace(/^www\./, "") : null;
}
export function isSocialUrl(url: string): boolean {
  const h = host(url);
  return !!h && SOCIAL_HOSTS.some(s => h === s || h.endsWith(`.${s}`));
}
function realDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Motivo por el que un evento no puede mostrarse; null si está respaldado. */
export function concertProblem(c: Concert): string | null {
  if (!c.artist?.trim()) return "sin artista";
  if (c.officialAct !== true) return "no se presenta el artista oficial";
  if (TRIBUTE.test(`${c.artist} ${c.tour ?? ""}`)) return "tributo o cover";
  if (c.origin !== "japon" && c.origin !== "kpop") return "origen fuera de alcance";
  if (!realDate(c.date)) return "fecha inválida";
  if (c.time !== undefined && !TIME.test(c.time)) return "hora inválida";
  if (!c.city?.trim() || !c.venue?.trim()) return "sin ciudad o recinto";
  if (!(c.status in STATUS_LABEL)) return "estado desconocido";
  if (!c.primary || !host(c.primary.url)) return "sin fuente primaria https";
  if (isSocialUrl(c.primary.url)) return "la fuente primaria es una red social";
  if (c.moreSources?.some(s => !host(s.url) || isSocialUrl(s.url))) return "fuente adicional inválida";
  if (c.tickets && (!host(c.tickets.url) || isSocialUrl(c.tickets.url))) return "ticketera inválida";
  if (c.social && (!host(c.social.url) || !isSocialUrl(c.social.url))) return "respaldo social inválido";
  if (!realDate(c.verifiedOn)) return "sin fecha de verificación";
  return null;
}

export function verifiedConcerts(list: readonly Concert[]): Concert[] {
  const seen = new Set<string>();
  return list.filter(c => {
    if (concertProblem(c) || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
}

/** Hoy en Chile (YYYY-MM-DD). */
export function chileToday(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const get = (type: string) => parts.find(p => p.type === type)?.value ?? "";
    const value = `${get("year")}-${get("month")}-${get("day")}`;
    if (realDate(value)) return value;
  } catch { /* sin datos de zona horaria: usar aproximación */ }
  return new Date(now.getTime() - 4 * 3600_000).toISOString().slice(0, 10);
}

export const isUpcoming = (c: Concert, today: string) => c.status !== "cancelado" && c.date >= today;

/** Próximos primero (del más cercano al más lejano), después los pasados (del más reciente al más antiguo). */
export function filterConcerts(list: readonly Concert[], filter: ConcertFilter, today: string): Concert[] {
  const ok = verifiedConcerts(list).filter(c =>
    filter === "todos" ? true : filter === "proximos" ? isUpcoming(c, today) : c.origin === filter);
  const future = ok.filter(c => c.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.artist.localeCompare(b.artist));
  const past = ok.filter(c => c.date < today).sort((a, b) => b.date.localeCompare(a.date) || a.artist.localeCompare(b.artist));
  return [...future, ...past];
}

const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function concertDateLabel(date: string, time?: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const base = `${day} ${d} de ${MONTHS[m - 1]} de ${y}`;
  return time ? `${base} · ${time} h (hora de Chile)` : `${base} · hora no publicada`;
}

/** Fuentes oficiales que se revisan a mano para mantener la lista. */
export const CONCERT_SOURCES: (ConcertLink & { kind: ConcertSourceKind })[] = [
  { kind: "productora", label: "DG Medios", url: "https://dgmedios.com/" },
  { kind: "productora", label: "Vlad Producciones", url: "https://vladproducciones.cl/" },
  { kind: "recinto", label: "Santander Arena", url: "https://www.santanderarena.cl/" },
  { kind: "recinto", label: "Teatro Caupolicán", url: "https://www.teatrocaupolican.cl/" },
  { kind: "ticketera", label: "Punto Ticket", url: "https://www.puntoticket.com/" },
  { kind: "ticketera", label: "Passline", url: "https://www.passline.com/" },
  { kind: "ticketera", label: "Ticketmaster Chile", url: "https://www.ticketmaster.cl/" },
];
export const CONCERTS_REVIEWED_ON = "2027-01-02";

// Solo eventos leídos en la página oficial indicada en `primary`. No agregar desde medios,
// agregadores, sitios de fans ni redes sociales sin una de esas páginas.
export const CONCERTS: Concert[] = [
  {
    id: "babymonster-2027-03-16",
    artist: "BABYMONSTER",
    tour: "2026-27 BABYMONSTER WORLD TOUR [CHOOM] IN SANTIAGO",
    origin: "kpop",
    date: "2027-03-16",
    time: "19:30",
    city: "Santiago",
    venue: "Santander Arena",
    status: "confirmado",
    statusNote: "Venta general abierta desde el 11 de diciembre de 2026.",
    officialAct: true,
    primary: { kind: "productora", label: "DG Medios", url: "https://dgmedios.com/proximos-shows/babymonster-en-chile-2027" },
    moreSources: [{ kind: "recinto", label: "Santander Arena", url: "https://www.santanderarena.cl/nuestra-cartelera/conciertos/babymonster" }],
    tickets: { label: "Punto Ticket", url: "https://www.puntoticket.com/babymonster-live-scl-2027" },
    verifiedOn: "2027-01-02",
  },
  {
    id: "mika-kobayashi-2027-04-02",
    artist: "Mika Kobayashi",
    origin: "japon",
    date: "2027-04-02",
    time: "20:00",
    city: "Santiago",
    venue: "Sala Metrónomo",
    status: "confirmado",
    statusNote: "Entradas a la venta. Evento para mayores de 14 años.",
    officialAct: true,
    primary: { kind: "ticketera", label: "Passline (publicado por el organizador)", url: "https://www.passline.com/eventos/mika-kobayashi" },
    tickets: { label: "Passline", url: "https://www.passline.com/eventos/mika-kobayashi" },
    verifiedOn: "2027-01-02",
  },
  {
    id: "seven-oops-2027-06-12",
    artist: "SEVEN OOPS (7!!)",
    origin: "japon",
    date: "2027-06-12",
    time: "17:00",
    city: "Santiago",
    venue: "Club Freedom",
    status: "confirmado",
    statusNote: "Entradas a la venta en el sitio de la productora.",
    officialAct: true,
    primary: { kind: "productora", label: "Vlad Producciones", url: "https://vladproducciones.cl/producto/sevenoops/" },
    tickets: { label: "Vlad Producciones", url: "https://vladproducciones.cl/producto/sevenoops/" },
    verifiedOn: "2027-01-02",
  },
];
