// Public metadata and account sync policy; independent from provider failures.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { deviceOffline, getConnectivity, startConnectivity } from "./connectivity";
const KEY="mi-anime:network-mode-v1";
export type NetworkMode="automatic"|"offline"|"online";
let mode:NetworkMode="automatic";
const WIFI_KEY="mi-anime:wifi-only-v1";
let wifiOnly=false;
let loaded:Promise<void>|undefined;
const listeners=new Set<()=>void>();
export function getNetworkMode(){return mode;}
export function networkReady(){
  if(!loaded){startConnectivity();loaded=Promise.all([AsyncStorage.getItem(KEY),AsyncStorage.getItem(WIFI_KEY)]).then(([v,w])=>{
    if(v==="offline"||v==="online"||v==="automatic")mode=v;
    wifiOnly=w==="1";
  }).catch(()=>undefined);}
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
  // El teléfono confirmó que no hay red: no se intenta ni se cuenta como fallo de la fuente.
  if(deviceOffline())throw new Error("Sin conexión a internet: se usan los datos guardados.");
}
/** Descargas pesadas (catálogo, imágenes, fichas) solo con Wi-Fi. */
export function getWifiOnly(){return wifiOnly;}
export async function setWifiOnly(value:boolean){
  await networkReady();
  await AsyncStorage.setItem(WIFI_KEY,value?"1":"0");
  wifiOnly=value;
  listeners.forEach(fn=>fn());
}
/** false cuando la preferencia Wi-Fi impide una descarga pesada con datos móviles. */
export function heavyDownloadsAllowed(){
  const c=getConnectivity();
  return mode!=="offline"&&!deviceOffline()&&(!wifiOnly||!c.known||c.wifi);
}
