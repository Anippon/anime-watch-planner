import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ServiceLink } from "@/components/app/ServiceLink";
import { logoAppearance, serviceBrand, serviceGradient, SERVICE_LINK_RADIUS, SERVICE_LOGO_APPEARANCE } from "@/lib/service-brand";
import * as phone from "../../expo/lib/service-brand";

const cases = [
  ["Crunchyroll", "crunchyroll.com", "crunchyroll"],
  ["Netflix", "netflix.com", "netflix"],
  ["Prime Video", "primevideo.com", "primevideo"],
  ["Disney+", "disneyplus.com", "disneyplus"],
  ["HIDIVE", "hidive.com", "hidive"],
  ["HBO Max", "max.com", "hbomax"],
  ["Paramount+", "paramountplus.com", "paramountplus"],
  ["Apple TV+", "tv.apple.com", "appletv"],
  ["Universal+", "universalplus.com", "universalplus"],
  ["YouTube Music", "music.youtube.com", "youtubemusic"],
  ["YouTube", "youtube.com", "youtube"],
  ["Spotify", "spotify.com", "spotify"],
  ["Apple Music", "music.apple.com", "applemusic"],
  ["AnimeThemes", "animethemes.moe", "animethemes"],
  ["Instagram", "instagram.com", "instagram"],
  ["X", "x.com", "x"],
  ["TikTok", "tiktok.com", "tiktok"],
  ["MyAnimeList", "myanimelist.net", "myanimelist"],
] as const;

function contrastWhite(hex: string) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
  return 1.05 / (luminance + 0.05);
}

describe("service branding across Android and web", () => {
  it("maps every supported provider to its own local PNG with the same appearance", () => {
    expect(Object.keys(SERVICE_LOGO_APPEARANCE)).toHaveLength(18);
    expect(phone.SERVICE_LOGO_APPEARANCE).toEqual(SERVICE_LOGO_APPEARANCE);
    for (const [label, domain, id] of cases) {
      const url = "https://" + domain + "/";
      expect(serviceBrand(label, url).logo).toBe(id);
      expect(serviceBrand(undefined, url).logo).toBe(id);
      expect(phone.serviceBrand(label, url)).toEqual(serviceBrand(label, url));
      expect(phone.serviceBrand(undefined, url).logo).toBe(id);
      expect(logoAppearance(id)).toBeDefined();
      const bytes = readFileSync(new URL(`../../expo/assets/service-logos/${id}.png`, import.meta.url));
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(bytes.readUInt32BE(16)).toBe(64);
      expect(bytes.readUInt32BE(20)).toBe(64);
      const brand = serviceBrand(label, url);
      for (const stop of serviceGradient(brand.bg)) expect(contrastWhite(stop)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("restores the approved white Crunchyroll mark and leaves original color assets untinted", () => {
    expect(logoAppearance("crunchyroll")).toEqual({ tile: "#FF5B00", tint: "#FFFFFF" });
    for (const id of ["animethemes", "disneyplus", "hidive", "primevideo", "universalplus"]) {
      expect(logoAppearance(id)?.original).toBe(true);
      expect(logoAppearance(id)?.tint).toBeUndefined();
    }
    expect(logoAppearance("netflix")?.tint).toBe("#E50914");
    expect(logoAppearance("spotify")?.tint).toBe("#1ED760");
  });
  it("uses rounded corners on both native layers and on the actual web link", () => {
    expect(SERVICE_LINK_RADIUS).toBe(14);
    expect(phone.SERVICE_LINK_RADIUS).toBe(SERVICE_LINK_RADIUS);
    const source = readFileSync(new URL("../../expo/components/app/ServiceLink.tsx", import.meta.url), "utf8");
    expect(source.match(/borderRadius: SERVICE_LINK_RADIUS/g)).toHaveLength(2);
    expect(source).toContain("tintColor: appearance.tint");
    for (const [, , id] of cases) expect(source).toContain(`service-logos/${id}.png`);
    const markup = renderToStaticMarkup(createElement(ServiceLink, {
      service: "Crunchyroll", url: "https://crunchyroll.com/", label: "Abrir en Crunchyroll",
    }));
    expect(markup).toContain("border-radius:14px");
    expect(markup).toContain("background-color:#FF5B00");
    expect(markup).toContain("background-color:#FFFFFF");
    expect(markup).toContain("mask-image:");
  });
  it("does not add a service mark to unrelated or manual links", () => {
    expect(serviceBrand("Manual", "https://example.org/").logo).toBeUndefined();
    expect(serviceBrand(undefined, "https://example.org/").logo).toBeUndefined();
    expect(serviceBrand("Otra", "https://www.netflix.com/").logo).toBeUndefined();
    expect(serviceBrand(undefined, "https://netflix.com.example.org/").logo).toBeUndefined();
    expect(serviceBrand(undefined, "https://notcrunchyroll.com/").logo).toBeUndefined();
  });
});
