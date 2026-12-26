import { expect, test } from "bun:test";
import { layoutIssues, type AuditedBox } from "../lib/layout-audit";
import { connectivityFrom } from "../lib/connectivity-state";

const win = { width: 390, height: 844, fontScale: 1.3 };
const box = (name: string, extra: Partial<AuditedBox>): AuditedBox => ({ key: "/x|" + name, name, route: "/x", x: 0, y: 0, width: 100, height: 50, at: 0, ...extra });

test("detecta el solapamiento de las estrellas con los botones TV/Full", () => {
  const issues = layoutIssues(win, [box("stars", { group: "song", width: 220 }), box("links", { group: "song", x: 180, width: 150 })]);
  expect(issues.map((i) => i.kind)).toEqual(["solapamiento"]);
  expect(issues[0]?.evidence).toContain("links");
});

test("filas separadas del mismo grupo no cuentan como solapamiento", () => {
  expect(layoutIssues(win, [box("stars", { group: "song", width: 260, height: 44 }), box("links", { group: "song", y: 52, width: 300 })])).toEqual([]);
});

test("detecta recortes, elementos invisibles y toques menores a 44 px", () => {
  const kinds = layoutIssues(win, [box("ancho", { windowX: 300, width: 200 }), box("vacio", { width: 0 }), box("tab", { tappable: true, height: 38 })]).map((i) => i.kind);
  expect(kinds).toEqual(["recorte", "invisible", "toque"]);
});

test("la conectividad distingue sin red, datos móviles y Wi-Fi", () => {
  const start = { known: false, online: true, wifi: false, changedAt: 0 };
  const off = connectivityFrom({ isConnected: false, type: "NONE" }, 10, start);
  expect(off).toEqual({ known: true, online: false, wifi: false, changedAt: 10 });
  expect(connectivityFrom({ isConnected: false, type: "NONE" }, 20, off)).toBe(off);
  expect(connectivityFrom({ isConnected: true, isInternetReachable: true, type: "WIFI" }, 30, off)).toEqual({ known: true, online: true, wifi: true, changedAt: 30 });
  expect(connectivityFrom({ isConnected: true, isInternetReachable: false, type: "CELLULAR" }, 40, off).online).toBe(false);
});
