import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/app-store";
import {
  artworkStorageKeys, chooseArtwork, chileDayKey, changePortableArtwork,
  readArtworkPreference, restorePortableArtwork, verifiedArtwork, WORK_ART_SESSION,
  writeArtworkPreference, type ArtworkCandidate, type ArtworkPreference, type WorkMediaIds,
} from "@/lib/work-media";

// Device cache is public gallery data only. Favorites live exclusively in the
// signed-in account snapshot (or the separate guest snapshot).
const publicStorage = {
  getItem: (key:string) => AsyncStorage.getItem("public:v2:"+key),
  setItem: (key:string,value:string) => AsyncStorage.setItem("public:v2:"+key,value),
};
export function useWorkArtwork(ids: WorkMediaIds, candidates: readonly ArtworkCandidate[]) {
  const { state, update } = useStore();
  const stableIds = useMemo(() => ({ anilistId: ids.anilistId ?? null, malId: ids.malId ?? null }), [ids.anilistId, ids.malId]);
  const idsKey = artworkStorageKeys(stableIds).join("|");
  const signature = JSON.stringify(verifiedArtwork(stableIds,candidates));
  const safeCandidates = useMemo(() => JSON.parse(signature) as ArtworkCandidate[], [signature]);
  const [cached,setCached] = useState<{ key:string; images:ArtworkCandidate[] }>();
  const [day,setDay] = useState(()=>chileDayKey());
  useEffect(()=>{
    let active=true;
    if(idsKey)void readArtworkPreference(publicStorage,stableIds).then(async stored=>{
      const images=verifiedArtwork(stableIds,[...safeCandidates,...(stored?.images??[])]);
      if(!active)return;
      setCached({key:idsKey,images});
      if(images.length&&JSON.stringify(images)!==JSON.stringify(stored?.images)) {
        await writeArtworkPreference(publicStorage,stableIds,{images,favoriteUrl:null,rotateDaily:true});
      }
    }).catch(()=>{});
    return()=>{active=false;};
  },[idsKey,stableIds,safeCandidates]);
  useEffect(()=>{const timer=setInterval(()=>setDay(chileDayKey()),60_000);return()=>clearInterval(timer);},[]);
  const candidatesNow=verifiedArtwork(stableIds,[...safeCandidates,...(cached?.key===idsKey?cached.images:[])]);
  const current=restorePortableArtwork(stableIds,candidatesNow,state?.personalPreferences);
  const selectedUrl=chooseArtwork(stableIds,current.images,current,day,WORK_ART_SESSION);
  const save=useCallback(async(patch:Partial<Pick<ArtworkPreference,"favoriteUrl"|"rotateDaily">>)=>{
    if(!state || !changePortableArtwork(state.personalPreferences,stableIds,current.images,patch))return null;
    update(previous=>{
      const next=changePortableArtwork(previous.personalPreferences,stableIds,current.images,patch);
      return next ? {...previous,personalPreferences:next}:previous;
    });
    return {...current,...patch};
  },[state,stableIds,current,update]);
  return {...current,selectedUrl,
    setFavorite:(url:string|null)=>save(url?{favoriteUrl:url,rotateDaily:false}:{favoriteUrl:null,rotateDaily:true}),
    setRotateDaily:(rotateDaily:boolean)=>save(rotateDaily?{rotateDaily:true,favoriteUrl:null}:{rotateDaily:false})};
}
