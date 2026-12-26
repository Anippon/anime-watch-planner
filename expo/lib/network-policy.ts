// Public metadata and account sync policy; independent from provider failures.
import AsyncStorage from "@react-native-async-storage/async-storage";
const KEY="mi-anime:network-mode-v1";
export type NetworkMode="automatic"|"offline"|"online";
let mode:NetworkMode="automatic";
let loaded:Promise<void>|undefined;
const listeners=new Set<()=>void>();
export function getNetworkMode(){return mode;}
export function networkReady(){
  if(!loaded)loaded=AsyncStorage.getItem(KEY).then(v=>{
    if(v==="offline"||v==="online"||v==="automatic")mode=v;
  }).catch(()=>undefined);
  return loaded;
}
export async function setNetworkMode(value:NetworkMode){
  await networkReady();
  await AsyncStorage.setItem(KEY,value);
  mode=value;
  listeners.forEach(fn=>fn());
}
export function subscribeNetworkMode(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
export async function requireNetwork(){
  await networkReady();
  if(mode==="offline")throw new Error("Modo sin conexión: se conservan los datos locales.");
}
