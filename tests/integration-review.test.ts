import { expect, test } from "bun:test";

import { serialized } from "../lib/character-search";
import { serviceBrand } from "../lib/service-brand";

test("la marca sale del servicio o del dominio, no del texto buscado", () => {
  expect(serviceBrand(undefined, "https://www.youtube.com/results?search_query=Disney+Netflix+OP").name).toBe("YouTube");
  expect(serviceBrand(undefined, "https://music.youtube.com/watch?v=x").name).toBe("YouTube Music");
  expect(serviceBrand(undefined, "https://x.com/example").name).toBe("X");
  expect(serviceBrand(undefined, "https://www.netflix.com/title/1").name).toBe("Netflix");
  expect(serviceBrand(undefined, "no es una url").name).toBe("");
});

test("cada plataforma del calendario conserva identidad propia", () => {
  for (const [service, expected] of [["Crunchyroll", "Crunchyroll"], ["Amazon Prime Video", "Prime Video"], ["HBO Max", "HBO Max"], ["Paramount+", "Paramount+"], ["Apple TV+", "Apple TV+"], ["Universal+", "Universal+"], ["HIDIVE", "HIDIVE"]] as const) {
    expect(serviceBrand(service, "https://www.google.com/search?q=a").name).toBe(expected);
  }
});

test("el indexado no se solapa y se recupera después de un fallo", async () => {
  const events: string[] = [];
  const run = serialized(async (id: string, fail: boolean) => {
    events.push("inicio " + id);
    await new Promise((resolve) => setTimeout(resolve, 5));
    events.push("fin " + id);
    if (fail) throw new Error(id);
  });
  const results = await Promise.allSettled([run("a", true), run("b", false)]);
  expect(events).toEqual(["inicio a", "fin a", "inicio b", "fin b"]);
  expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled"]);
});
