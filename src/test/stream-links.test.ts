import { describe, expect, it } from "vitest";
import { SEED_SERIES } from "@/data/seed";
import { blankSeries } from "@/lib/season";
import { streamLinkAccessibilityLabel, streamLinkLabel, streamLinks } from "@/lib/schedule";
import type { LiveInfo } from "@/lib/types";

const seededDirect = SEED_SERIES.find((series) => series.streamUrl);

describe("streamLinks: directos y búsquedas", () => {
  it("conserva como directo el único destino HTTPS de contenido presente en seed", () => {
    expect(seededDirect?.title).toBe("Fruits Basket");
    if (!seededDirect?.streamUrl) throw new Error("Falta el streamUrl local usado como regresión");

    expect(streamLinks(seededDirect, undefined)[0]).toEqual({
      site: "Crunchyroll",
      url: seededDirect.streamUrl,
      direct: true,
      manual: false,
    });
  });

  it("usa búsqueda si el URL guardado es una búsqueda, no una ficha", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Crunchyroll";
    series.streamUrl = "https://www.crunchyroll.com/es/search?q=Fruits%20Basket";

    expect(streamLinks(series, undefined)[0]).toEqual({
      site: "Crunchyroll",
      url: "https://www.crunchyroll.com/es/search?q=Fruits%20Basket",
      direct: false,
      manual: false,
    });
  });

  it("abre enlaces HTTPS fuera del dominio oficial como manuales no verificados", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Netflix";
    series.streamUrl = seededDirect?.streamUrl ?? null;

    const link = streamLinks(series, undefined)[0];
    expect(link).toMatchObject({
      site: "Netflix",
      url: seededDirect?.streamUrl,
      direct: false,
      manual: true,
    });
    expect(link && streamLinkLabel(link)).toBe("Manual · no verificado");
    expect(link && streamLinkAccessibilityLabel(link, series.title)).toBe("Abrir enlace manual no verificado de Fruits Basket");
  });

  it("abre una URL HTTPS del proveedor Otra sin inferir disponibilidad", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Otra";
    series.streamUrl = "https://stream.example/watch/fruits-basket";

    const link = streamLinks(series, undefined)[0];
    expect(link).toEqual({
      site: "Otra",
      url: "https://stream.example/watch/fruits-basket",
      direct: false,
      manual: true,
    });
    expect(streamLinkLabel(link!)).toBe("Manual · no verificado");
  });

  it("mantiene las demás búsquedas Multi junto al enlace manual", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Multi";
    series.streamUrl = "https://watch.example/title/123";

    const links = streamLinks(series, undefined);
    expect(links.map(({ site, manual }) => ({ site, manual }))).toEqual([
      { site: "Crunchyroll", manual: true },
      { site: "Netflix", manual: false },
      { site: "Disney+", manual: false },
    ]);
    expect(links[1]?.url).toContain("netflix.com/search");
    expect(links[2]?.url).toContain("disneyplus.com/search");
  });

  it("no trata dominios parecidos a uno oficial como oficiales", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Crunchyroll";
    series.streamUrl = "https://www.crunchyroll.com.evil.example/series/123";

    const link = streamLinks(series, undefined)[0];
    expect(link).toMatchObject({ direct: false, manual: true, url: series.streamUrl });
    expect(link && streamLinkLabel(link)).toBe("Manual · no verificado");
  });

  it("rechaza HTTP, credenciales y esquemas no web para enlaces manuales", () => {
    for (const unsafeUrl of [
      "http://stream.example/watch/123",
      "https://user:password@stream.example/watch/123",
      "javascript:alert(1)",
    ]) {
      const series = blankSeries("Fruits Basket", "simulcast");
      series.platform = "Crunchyroll";
      series.streamUrl = unsafeUrl;

      const link = streamLinks(series, undefined)[0];
      expect(link).toMatchObject({ site: "Crunchyroll", direct: false, manual: false });
      expect(link?.url).toContain("crunchyroll.com/es/search");
    }
  });

  it("solo acepta enlaces AniList STREAMING si coinciden sitio y dominio oficial", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Crunchyroll";
    const officialLive = {
      links: [{ site: "Crunchyroll", url: seededDirect?.streamUrl ?? "" }],
    } as LiveInfo;
    const mismatchedLive = {
      links: [{ site: "Netflix", url: seededDirect?.streamUrl ?? "" }],
    } as LiveInfo;

    expect(streamLinks(series, officialLive)[0]?.direct).toBe(true);
    expect(streamLinks(series, mismatchedLive)[0]).toMatchObject({
      site: "Crunchyroll",
      direct: false,
      manual: false,
    });
  });

  it("no infiere plataforma para etiquetas de disponibilidad incierta", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Sin confirmar (S1 CR)";

    expect(streamLinks(series, undefined)[0]).toMatchObject({
      site: "Sin confirmar (S1 CR)",
      direct: false,
      manual: false,
    });
  });
});


describe("HIDIVE alternate destination", () => {
  it("keeps alternate destination separate from the official HIDIVE link", () => {
    const series = blankSeries("Nia Liston", "simulcast");
    series.platform = "HIDIVE";
    series.hidiveAltUrl = "https://example.org/watch/nia-liston";
    const official = streamLinks(series, undefined)[0];
    expect(official?.site).toBe("HIDIVE");
    expect(official?.url).not.toBe(series.hidiveAltUrl);
    expect(series.hidiveAltUrl).toBe("https://example.org/watch/nia-liston");
  });
});
