import { expect, it } from "vitest";
import { hasMusic, poster, seasonFor } from "./artwork";
import { initialState } from "./initial";
import type { LiveInfo } from "./types";

it("mantiene los créditos de Fruits Basket y cambia de portada al comenzar cada temporada", () => {
  const s = initialState().series.find(x=>x.id==="fruits-basket")!;
  expect(hasMusic(s)).toBe(true);
  const covers = { 105334:{anilistId:105334,malId:38680,cover:"uno"},111762:{anilistId:111762,malId:40417,cover:"dos"},124194:{anilistId:124194,malId:42938,cover:"final"} } as unknown as Record<number,LiveInfo>;
  expect([1,25,26,50,51,63].map(ep=>poster(s,covers,ep))).toEqual(["uno","uno","dos","dos","final","final"]);
  expect(seasonFor(s,64)).toBe(2);
});
