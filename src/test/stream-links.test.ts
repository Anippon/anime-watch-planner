import { describe, expect, it } from "vitest";
import { SEED_SERIES } from "@/data/seed";
import { blankSeries } from "@/lib/season";
import { streamLinks } from "@/lib/schedule";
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
    });
  });

  it("rechaza destinos cuyo dominio no corresponde al servicio elegido", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Netflix";
    series.streamUrl = seededDirect?.streamUrl ?? null;

    const link = streamLinks(series, undefined)[0];
    expect(link?.site).toBe("Netflix");
    expect(link?.direct).toBe(false);
    expect(link?.url).toContain("netflix.com/search");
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
    });
  });

  it("no infiere plataforma para etiquetas de disponibilidad incierta", () => {
    const series = blankSeries("Fruits Basket", "simulcast");
    series.platform = "Sin confirmar (S1 CR)";

    expect(streamLinks(series, undefined)[0]).toMatchObject({
      site: "Sin confirmar (S1 CR)",
      direct: false,
    });
  });
});
