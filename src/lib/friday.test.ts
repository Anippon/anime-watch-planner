import { it, expect } from "vitest";
import { initialState } from "./initial";
import { fridaySlot, linkedFridays, nextFridayAfter, toggleEpisode } from "./schedule";
import { autoConnect, isPrelude, potentialParents } from "./franchise";
import type { UserState, LiveInfo, Film } from "./types";

const ctx={live:{},mal:{}};
const today="2026-12-26";
const state=initialState();
const film=state.films.find(isPrelude)!;
const fb=state.series.find(s=>s.id==="fruits-basket")!;
const slot=(s:UserState,d:string)=>fridaySlot(s,d,ctx,today)?.film?.id;

it("reserva prelude después de los 63 episodios y nunca en la cola anterior",()=>{
  expect(film.afterId).toBe(fb.id);
  expect(linkedFridays(state,ctx,today).get(film.id)).toBe("2027-04-02");
  expect(slot(state,"2027-04-02")).toBe(film.id);
  expect(slot({...state,films:[film]},"2027-01-08")).toBeFalsy();
  expect(nextFridayAfter("2027-04-01")).toBe("2027-04-02");
  expect(nextFridayAfter("2027-04-02")).toBe("2027-04-09");
  expect(nextFridayAfter("2027-04-03")).toBe("2027-04-09");
});
it("prioriza la fecha real y mantiene el progreso independiente",()=>{
  const before={...state,watched:{[fb.id]:Array.from({length:62},(_,i)=>i+1)}};
  const done=toggleEpisode(before,fb.id,63,"2027-04-02");
  expect(slot(done,"2027-04-09")).toBe(film.id);
  expect(slot(done,"2027-04-02")).not.toBe(film.id);
  expect(done.films.find(isPrelude)?.watched).toBe(false);
  const undone=toggleEpisode(done,fb.id,63,"2027-04-02");
  expect(linkedFridays(undone,ctx,"2027-04-02").has(film.id)).toBe(false);
});
it("respeta estrenos, orden y viernes ocupados",()=>{
  const ova:Film={...film,id:"extra",type:"ova",afterId:film.id,releaseDate:"2027-04-16"};
  const occupied:Film={...film,id:"other",date:"2027-04-02",watched:true};
  const st={...state,films:[film,ova,occupied]};
  expect(slot(st,"2027-04-02")).toBe("other");
  expect(slot(st,"2027-04-09")).toBe(film.id);
  expect(slot(st,"2027-04-16")).toBe("extra");
  expect(potentialParents(st,film.id).some(x=>x.id===ova.id)).toBe(false);
});
it("reconoce la temporada final sin duplicar la película",()=>{
  const st={...state, films:[{...film,afterId:undefined}]};
  const linked=autoConnect(st,{136192:{prequels:[124194]} as LiveInfo});
  expect(linked.films[0]?.afterId).toBe(fb.id);
});
