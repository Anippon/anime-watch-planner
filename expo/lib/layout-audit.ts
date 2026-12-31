// Autodiagnóstico visual: los componentes instrumentados informan su tamaño y posición,
// y aquí se detectan recortes, solapamientos, elementos invisibles y toques demasiado pequeños.
export interface AuditedBox {
  key: string;
  name: string;
  route: string;
  /** Hermanos del mismo grupo comparten contenedor: se comparan entre sí. */
  group?: string;
  tappable?: boolean;
  /** Posición dentro de su contenedor (onLayout). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Borde izquierdo en la ventana (measureInWindow); undefined si no se pudo medir. */
  windowX?: number;
  at: number;
}
export type LayoutProblem = "invisible" | "recorte" | "solapamiento" | "toque";
export interface LayoutIssue {
  id: string;
  kind: LayoutProblem;
  route: string;
  component: string;
  evidence: string;
}
const boxes = new Map<string, AuditedBox>();
const MIN_TOUCH = 44;

export function reportBox(box: AuditedBox) { boxes.set(box.key, box); }
export function forgetBox(key: string) { boxes.delete(key); }
export function auditedBoxes() { return [...boxes.values()]; }
export function clearAudit() { boxes.clear(); }

const px = (n: number) => Math.round(n);

export function layoutIssues(window: { width: number; height: number; fontScale?: number }, list: AuditedBox[] = auditedBoxes()): LayoutIssue[] {
  const out: LayoutIssue[] = [];
  const scale = window.fontScale ? ` · texto ×${window.fontScale.toFixed(2)}` : "";
  const add = (kind: LayoutProblem, b: AuditedBox, evidence: string) => out.push({ id: `layout:${kind}:${b.route}:${b.name}`, kind, route: b.route, component: b.name, evidence: `${evidence} · pantalla ${px(window.width)}×${px(window.height)}${scale}` });
  for (const b of list) {
    if (b.width < 1 || b.height < 1) { add("invisible", b, `tamaño ${px(b.width)}×${px(b.height)}`); continue; }
    if (b.windowX != null && (b.windowX < -1 || b.windowX + b.width > window.width + 1)) add("recorte", b, `ocupa de ${px(b.windowX)} a ${px(b.windowX + b.width)} px de ancho`);
    if (b.tappable && (b.width < MIN_TOUCH - 0.5 || b.height < MIN_TOUCH - 0.5)) add("toque", b, `área táctil ${px(b.width)}×${px(b.height)} (mínimo ${MIN_TOUCH})`);
  }
  const groups = new Map<string, AuditedBox[]>();
  for (const b of list) if (b.group && b.width >= 1 && b.height >= 1) groups.set(b.route + "|" + b.group, [...(groups.get(b.route + "|" + b.group) ?? []), b]);
  for (const members of groups.values()) {
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
      const a = members[i]!, b = members[j]!;
      const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (w > 2 && h > 2) add("solapamiento", a, `se cruza ${px(w)}×${px(h)} px con ${b.name}`);
    }
  }
  return out;
}
