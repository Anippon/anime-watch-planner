import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, type AppStateStatus } from "react-native";

const SESSION_KEY = "phone-session-diagnostic-v1";
type Marker = { state: "active" | "background" | "expected-restart"; at: number };
let previous: Marker | null | undefined;
let startPromise: Promise<void> | undefined;

async function writeMarker(state: Marker["state"]) {
  const marker: Marker = { state, at: Date.now() };
  try { await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(marker)); } catch { /* Diagnosis will report unavailable. */ }
}

export function startPhoneSessionTracking() {
  if (startPromise) return startPromise;
  startPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(SESSION_KEY);
      const value = raw ? JSON.parse(raw) as Marker : null;
      previous = value && ["active", "background", "expected-restart"].includes(value.state) ? value : null;
      await writeMarker("active");
      AppState.addEventListener("change", (state: AppStateStatus) => {
        void writeMarker(state === "active" ? "active" : "background");
      });
    } catch { previous = null; }
  })();
  return startPromise;
}

export async function markExpectedAppRestart() {
  await startPhoneSessionTracking();
  await writeMarker("expected-restart");
}

export async function previousSessionStatus(): Promise<{status:"Correcto"|"Revisar"|"Sin dato";detail:string}> {
  await startPhoneSessionTracking();
  if (previous === undefined) return { status: "Sin dato", detail: "El almacenamiento local no permitió leer el registro de sesión." };
  if (!previous) return { status: "Sin dato", detail: "Todavía no existe una sesión anterior registrada para comparar." };
  if (previous.state === "active") return { status: "Revisar", detail: `La app se cerró o reinició mientras estaba en primer plano (${new Date(previous.at).toLocaleString("es-CL")}). Puede ser un cierre inesperado; la causa no queda expuesta por Android.` };
  if (previous.state === "expected-restart") return { status: "Correcto", detail: `El último reinicio quedó marcado como esperado por una actualización (${new Date(previous.at).toLocaleString("es-CL")}).` };
  return { status: "Correcto", detail: `La sesión anterior pasó a segundo plano normalmente (${new Date(previous.at).toLocaleString("es-CL")}); no se detecta un cierre en primer plano.` };
}

async function request(name:string,url:string,init?:RequestInit):Promise<{id:string;title:string;status:"Correcto"|"Revisar"|"Sin dato";detail:string}>{
  const controller=new AbortController();
  let timedOut=false;
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},8000);
  const started=Date.now();
  try{
    const response=await fetch(url,{...init,signal:controller.signal,headers:{"Content-Type":"application/json",...(init?.headers??{})}});
    let detail=`Respuesta HTTP ${response.status} · ${Date.now()-started} ms.`;
    if(!response.ok){
      try{
        const body=(await response.text()).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,220);
        if(body)detail+=` · ${body}`;
      }catch{/* El cuerpo de error puede no estar disponible en Android. */}
    }
    return {id:`service-${name.toLowerCase()}`,title:name,status:response.ok?"Correcto":"Revisar",detail};
  }catch(error){
    return {id:`service-${name.toLowerCase()}`,title:name,status:"Revisar",detail:timedOut?"La prueba superó 8 segundos; revisa red o demora del servicio.":error instanceof Error?`La solicitud no llegó a recibir HTTP: ${error.message}`:"La solicitud no llegó a recibir respuesta HTTP."};
  }finally{clearTimeout(timer);}
}

/** Solo se llama por acción manual. Envía consultas públicas mínimas sin identidad ni datos del usuario. */
export function probeServiceEndpoints(){
  return Promise.all([
    request("Tenrai","https://api.tenrai.org/v1/anime/1/themes"),
    request("AniList","https://graphql.anilist.co",{method:"POST",body:JSON.stringify({query:"query { Media(id: 15125, type: ANIME) { id } }"})}),
  ]);
}
