import { expect, test } from "bun:test";

import { blankSeries } from "../lib/season";
import { streamLinkAccessibilityLabel, streamLinkLabel, streamLinks } from "../lib/schedule";

test("un enlace oficial conserva Abrir y no afirma disponibilidad territorial", () => {
  const series = blankSeries("Fruits Basket", "simulcast");
  series.platform = "Crunchyroll";
  series.streamUrl = "https://www.crunchyroll.com/series/GY8V7MR0R";

  const link = streamLinks(series, undefined)[0]!;
  expect(link).toMatchObject({ direct: true, manual: false });
  expect(streamLinkLabel(link)).toBe("Abrir en Crunchyroll");
});

test("un enlace HTTPS externo se abre solo con etiqueta manual no verificada", () => {
  const series = blankSeries("Fruits Basket", "simulcast");
  series.platform = "Netflix";
  series.streamUrl = "https://watch.example/title/123";

  const link = streamLinks(series, undefined)[0]!;
  expect(link).toMatchObject({ url: series.streamUrl, direct: false, manual: true });
  expect(streamLinkLabel(link)).toBe("Manual · no verificado");
  expect(streamLinkAccessibilityLabel(link, series.title)).toBe("Abrir enlace manual no verificado de Fruits Basket");
});

test("Otra permite abrir HTTPS y sigue sin presentar disponibilidad confirmada", () => {
  const series = blankSeries("Fruits Basket", "simulcast");
  series.platform = "Otra";
  series.streamUrl = "https://stream.example/watch/123";

  expect(streamLinks(series, undefined)[0]).toMatchObject({
    url: series.streamUrl,
    direct: false,
    manual: true,
  });
});

test("HTTP y URLs con credenciales no se abren como enlaces manuales", () => {
  for (const unsafeUrl of [
    "http://watch.example/title/123",
    "https://user:password@watch.example/title/123",
  ]) {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Crunchyroll";
    series.streamUrl = unsafeUrl;

    expect(streamLinks(series, undefined)[0]).toMatchObject({
      direct: false,
      manual: false,
    });
    expect(streamLinks(series, undefined)[0]?.url).toContain("crunchyroll.com/es/search");
  }
});
