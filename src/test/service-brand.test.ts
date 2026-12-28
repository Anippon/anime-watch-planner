import { describe, expect, it } from "vitest";
import { serviceBrand } from "@/lib/service-brand";

describe("service brand metadata", () => {
  it("resolves known services to local logo IDs", () => {
    expect(serviceBrand("Crunchyroll", "https://www.crunchyroll.com/").logo).toBe("crunchyroll");
    expect(serviceBrand("YouTube Music", "https://music.youtube.com/").logo).toBe("youtubemusic");
  });

  it("does not invent an icon for manual or unknown links", () => {
    expect(serviceBrand("Manual", "https://example.org/").logo).toBeUndefined();
    expect(serviceBrand(undefined, "https://example.org/").logo).toBeUndefined();
  });

  it("uses an explicit provider label instead of an unrelated URL match", () => {
    expect(serviceBrand("Otra", "https://www.netflix.com/").logo).toBeUndefined();
  });
});
