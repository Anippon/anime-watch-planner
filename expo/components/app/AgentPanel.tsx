import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";
import { AGENT_ORIGIN, probeAgent, askAgent, disconnectAgent, forgetProposal, lastProposal, readPair, refreshAgentConfig, savePair, savedAgentConfig, hasGuestPair, linkSavedGuestPair, proposalHistory, retryProposalSync, type AgentConfig, type AgentProposal, type AgentTask, type AgentWork, type SavedProposal } from "@/lib/agent-client";
import { useLovableSession } from "@/lib/lovable-auth-phone";
import { createAgentActionGate } from "@/lib/agent-protocol";
import { translateText } from "@/lib/translate";
const note="text-[13px] text-muted-foreground";
const routerDiagnostic:Record<string,string>={"not-configured":"Falta configurar la clave","catalogue-received":"Catálogo recibido","no-eligible-free-models":"No se encontraron modelos con precio cero verificado","http-401":"Clave rechazada","http-403":"Acceso rechazado","http-429":"Límite del proveedor","timeout":"Tiempo de espera agotado","runtime-invocation":"Error de conexión del servidor","network-type-error":"Error de conexión del servidor","network-error":"Error de conexión del servidor","catalogue-unreachable":"Catálogo inaccesible","invalid-catalogue":"Catálogo inválido","invalid-json":"Catálogo inválido","redirect-refused":"Redirección fuera de la API autorizada","runtime-function":"Error de conexión del servidor"};
const inputClass="rounded-control bg-secondary px-3 py-3 min-h-[44px]";
const message=(e:unknown)=>e instanceof Error?e.message:"No se pudo completar la consulta.";
export function AgentPanel(){
  const session=useLovableSession();
  if(session.status==="loading")return null;
  const owner=session.status==="signedIn"?session.user.id:null;
  return <AgentPanelForOwner key={owner??"guest"} owner={owner}/>;
}
function AgentPanelForOwner({owner}:{owner:string|null}){
  const colors=useThemeColors();
  type Action="refresh"|"probe"|"unlink"|"pair";
  const [token,setToken]=useState(""),[config,setConfig]=useState<AgentConfig>(),[paired,setPaired]=useState(false),[busy,setBusy]=useState<Action|null>(null),[initializing,setInitializing]=useState(Platform.OS!=="web"),[status,setStatus]=useState(""),[probe,setProbe]=useState<AgentProposal>();
  const [known,setKnown]=useState(false),[savedGuest,setSavedGuest]=useState(false);
  const gate=useRef(createAgentActionGate()).current;
  const run=async(kind:Action,action:()=>Promise<void>)=>{
    const ticket=gate.start();if(!ticket)return;
    setBusy(kind);setStatus("");
    try{await action();}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}
  };
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(Platform.OS==="web")return;
    setInitializing(true);setKnown(false);
    let active=true;
    void (async()=>{
      try{
        const p=await readPair(owner);
        if(!active)return;
        setKnown(true);
        if(!p){if(owner!==null)void hasGuestPair().then(v=>{if(active)setSavedGuest(v);},()=>{});setInitializing(false);return;}
        const cached=await savedAgentConfig(owner);
        if(!active)return;
        if(cached)setConfig(cached);
        setPaired(true);setInitializing(false);
        // Automatic and manual refresh share the same lock, so a cold start
        // cannot issue two catalogue reads or overwrite a newer response.
        await run("refresh",async()=>{
          try{const fresh=await refreshAgentConfig(owner);if(active){setConfig(fresh);setStatus("Catálogo actualizado.");}}
          catch(e){if(active)setStatus(message(e));}
        });
      }catch(e){if(active){setInitializing(false);setStatus(message(e));}}
    })();
    return()=>{active=false;};
  },[attempt,owner]);
  const disabled=initializing||busy!==null;
  const actionStatus=busy==="refresh"?"Actualizando catálogo de modelos…":busy==="probe"?"Consultando la IA; puede tardar si un proveedor no responde…":busy==="unlink"?"Desvinculando servicio…":busy==="pair"?"Comprobando código de vinculación…":"";
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">IA integrada</Text>
    <Text className={note}>Servicio privado opcional. Los modelos y límites pueden cambiar desde el servidor sin instalar otro APK. La IA genera propuestas; no altera tu biblioteca ni sustituye MAL o la traducción local.</Text>
    {Platform.OS==="web"?<Text className={note}>Vinculación disponible únicamente en la app instalada.</Text>:<>
      {initializing?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Text className={note}>Comprobando vinculación guardada…</Text></View>:!known?<Button onPress={()=>setAttempt(a=>a+1)}>Reintentar comprobación</Button>:paired?<>
        <Text className="font-semibold">{owner!==null?"Servicio vinculado a tu cuenta":"Servicio vinculado solo a este teléfono"}</Text><Text className={note}>{AGENT_ORIGIN}</Text>
        <Button disabled={disabled} accessibilityState={{disabled,busy:busy==="refresh"}} onPress={()=>void run("refresh",async()=>{setConfig(await refreshAgentConfig(owner));setStatus("Catálogo actualizado.");})}>{busy==="refresh"?"Actualizando modelos…":"Actualizar modelos"}</Button>
        <Button variant="tinted" disabled={disabled||!config?.models.length} accessibilityState={{disabled:disabled||!config?.models.length,busy:busy==="probe"}} onPress={()=>void run("probe",async()=>{setProbe(undefined);const result=await probeAgent(owner);setProbe(result);setStatus("El servidor respondió con una inferencia real.");})}>{busy==="probe"?"Probando respuesta de IA…":"Probar respuesta de IA"}</Button>
        {probe?<View className="rounded-control bg-secondary gap-inline p-item"><Text className="font-semibold">{probe.model.provider} · {probe.model.id}</Text><Text>{probe.reply}</Text><Text className={note}>{`${probe.remaining} intentos diarios restantes según las cuotas del servicio`}</Text></View>:null}
        <Button variant="ghost" disabled={disabled} accessibilityState={{disabled,busy:busy==="unlink"}} onPress={()=>void run("unlink",async()=>{await disconnectAgent(owner);setPaired(false);setToken("");setConfig(undefined);setProbe(undefined);setStatus("Servicio desvinculado. Las propuestas guardadas en fichas se conservan.");})}>{busy==="unlink"?"Desvinculando…":"Desvincular"}</Button>
      </>:<>
        <Text className={note}>{owner!==null?"Vincula una sola vez tu cuenta. Los próximos teléfonos recuperarán el servicio automáticamente.":"En modo invitado, la vinculación queda solo en este teléfono."} Introduce el código de Cloudflare; no pegues claves de proveedores.</Text>
        <Text className={note}>{AGENT_ORIGIN}</Text>
        {owner!==null&&savedGuest?<Button variant="tinted" disabled={disabled} onPress={()=>void run("pair",async()=>{const c=await linkSavedGuestPair(owner);setConfig(c);setPaired(true);setSavedGuest(false);setStatus("Servicio vinculado a tu cuenta.");})}>Vincular a esta cuenta el código guardado en el teléfono</Button>:null}
        <TextInput className={inputClass} style={{color:colors.foreground}} editable={!disabled} accessibilityLabel="Código privado de vinculación" placeholder="Código privado" placeholderTextColor="#888" secureTextEntry autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken}/>
        <Button disabled={disabled||!token} accessibilityState={{disabled:disabled||!token,busy:busy==="pair"}} onPress={()=>void run("pair",async()=>{const c=await savePair(AGENT_ORIGIN,token,owner);setConfig(c);setToken("");setPaired(true);setStatus("Servicio vinculado.");})}>{busy==="pair"?"Comprobando código…":"Comprobar y vincular"}</Button>
      </>}
      {busy?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Text accessibilityLiveRegion="polite" className={note}>{actionStatus}</Text></View>:null}
      {status?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" className={note}>{status}</Text>:null}
      {config?<>
        <Text className="font-semibold">{config.models.length} modelos habilitados · hasta {config.dailyLimit.toLocaleString("es-CL")} intentos diarios combinados</Text>
        <Text className={note}>{`Última consulta: ${new Date(config.checkedAt).toLocaleString("es-CL")} · cada intento de modelo consume cuota; el límite real del proveedor puede ser menor.`}</Text>
        {config.providers.map(provider=>{const count=config.models.filter(m=>m.provider===provider).length;const quota=config.quotaByProvider?.find(q=>q.provider===provider);return <Text key={provider} className={note}>{provider}: {count?`${count} modelos ${provider==="openrouter"?"con precio cero comprobado":"confirmados por el propietario"}`:"sin modelos habilitados"}{quota? ` · hasta ${quota.daily.toLocaleString("es-CL")}/día`:""}</Text>;})}
        {config.minuteLimit!==undefined?<Text className={note}>Protección del servicio: hasta {config.minuteLimit} intentos por minuto. Si se agota un proveedor, se intenta otro disponible.</Text>:null}
        {config.openrouterDiagnostic?<Text className={note}>OpenRouter: {routerDiagnostic[config.openrouterDiagnostic]??"No se pudo comprobar el catálogo"}</Text>:null}
        {config.models.slice(0,50).map(m=><Text key={`${m.provider}/${m.id}`} className={note}>{m.provider} · {m.label}</Text>)}
        {config.models.length>50?<Text className={note}>Se muestran los primeros 50; las consultas pueden usar los demás.</Text>:null}
      </>:null}
    </>}
  </View>;
}
export function AgentWorkPanel({work}:{work:AgentWork}){
  const session=useLovableSession();
  if(session.status==="loading")return null;
  const owner=session.status==="signedIn"?session.user.id:null;
  return <AgentWorkForOwner work={work} owner={owner} key={JSON.stringify([owner,work.ids.mal,work.ids.anilist,work.adaptation])}/>;
}
function AgentWorkForOwner({work,owner}:{work:AgentWork;owner:string|null}){
  const colors=useThemeColors(); const [available,setAvailable]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState<AgentTask|"erase"|"sync"|null>(null),[status,setStatus]=useState(""),[question,setQuestion]=useState(""),[last,setLast]=useState<SavedProposal>();
  useEffect(()=>{if(Platform.OS==="web")return;let active=true;void readPair(owner).then(p=>{if(active)setAvailable(!!p);},()=>{});void lastProposal(work,owner).then(p=>{if(active)setLast(p);});return()=>{active=false;};},[work.adaptation,work.ids.mal,work.ids.anilist,owner]);
  const gate=useRef(createAgentActionGate()).current;
  const run=async(task:AgentTask,text:string)=>{const ticket=gate.start();if(!ticket)return;setBusy(task);setStatus("");try{const r=await askAgent(work,task,text,undefined,owner);setLast(r.saved);setStatus(r.persisted?(owner===null?"Propuesta guardada localmente.":"Propuesta guardada en tu cuenta."):r.local?"Propuesta guardada solo en este teléfono; no está sincronizada.":"Propuesta recibida; no se pudo guardar.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const translateSynopsis=async()=>{const synopsis=work.synopsis;if(!synopsis)return;const ticket=gate.start();if(!ticket)return;setBusy("translate");setStatus("");try{const result=await translateText(synopsis,[work.title],{force:true,provider:"gemini"});setStatus(result?.unsaved?"Gemini respondió, pero falló el guardado local; la ficha conserva el texto anterior.":result?"Traducción de Gemini guardada en la caché de esta ficha.":"La sinopsis ya está en español; no se consultó Gemini.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const erase=async()=>{const ticket=gate.start();if(!ticket)return;setBusy("erase");setStatus("");try{await forgetProposal(work,owner);setLast(undefined);setHistory([]);setNextBefore(null);setHistoryOpen(false);setStatus("Propuesta borrada.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const [history,setHistory]=useState<{id:number;value:SavedProposal}[]>([]),[nextBefore,setNextBefore]=useState<number|null>(null),[historyOpen,setHistoryOpen]=useState(false),[historyLoading,setHistoryLoading]=useState(false);
  const loadHistory=async(more:boolean)=>{if(owner===null||historyLoading)return;setHistoryLoading(true);try{const page=await proposalHistory(work,owner,more?nextBefore??undefined:undefined);setHistory(old=>more?[...old,...page.items]:page.items);setNextBefore(page.nextBefore);setHistoryOpen(true);}catch(e){setStatus(message(e));}finally{setHistoryLoading(false);}};
  const sync=async()=>{if(owner===null||!last)return;const ticket=gate.start();if(!ticket)return;setBusy("sync");setStatus("");try{setLast(await retryProposalSync(work,owner,last));setStatus("Propuesta recuperable desde tu cuenta.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const disabled=busy!==null||historyLoading;
  const pending=last?.unsynced===true;
  if(!available&&!last&&owner===null)return null;
  const exact=!!(work.ids.mal||work.ids.anilist);
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">Asistente de esta ficha</Text>
    <Text className={note}>{work.adaptation}{work.ids.mal?` · MAL ${work.ids.mal}`:""}{work.ids.anilist?` · AniList ${work.ids.anilist}`:""}</Text>
    <Button variant="tinted" onPress={()=>setOpen(v=>!v)}>{open?"Ocultar asistente":"Consultar IA"}</Button>
    {open?<>
      <Text className={note}>Solo se envían los datos públicos de esta adaptación y la consulta que escribas. Puede consultar la ficha pública de AniList por ID; no tiene búsqueda web abierta ni acceso a tu calendario. Contrasta las propuestas con la fuente.</Text>
      {!exact?<Text className={note}>Falta identificar esta adaptación. No se enviará la ficha de la temporada anterior.</Text>:null}
      <Button disabled={!available||!exact||disabled||pending} onPress={()=>void run("audit","Revisa inconsistencias en los datos de esta ficha: identidad, formato, episodios, canciones e imágenes. Señala qué falta comprobar; no inventes datos.")}>{busy==="audit"?"Revisando metadatos…":"Revisar metadatos"}</Button>
      {work.synopsis?<Button variant="tinted" disabled={!available||!exact||disabled||pending} onPress={()=>void translateSynopsis()}>{busy==="translate"?"Traduciendo con Gemini…":"Traducir sinopsis con Gemini y guardar"}</Button>:null}
      <TextInput className={inputClass} style={{color:colors.foreground}} placeholder="Consulta sobre esta adaptación" placeholderTextColor="#888" accessibilityLabel="Pregunta sobre el anime" value={question} onChangeText={setQuestion} multiline maxLength={5000}/>
      <Button variant="tinted" disabled={!available||!exact||disabled||pending||!question.trim()} onPress={()=>void run("question",question)}>{busy==="question"?"Consultando…":"Preguntar"}</Button>
      {busy?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Text className={note} accessibilityLiveRegion="polite">{busy==="erase"?"Borrando propuesta…":busy==="sync"?"Sincronizando sin consultar otro modelo…":"Consultando modelos gratuitos…"}</Text></View>:null}
      {status?<Text accessibilityRole="alert" className={note}>{status}</Text>:null}
      {owner!==null?<Button variant="ghost" disabled={disabled} onPress={()=>void loadHistory(false)}>{historyLoading?"Cargando…":"Recuperar historial de mi cuenta"}</Button>:null}
      {historyOpen?<View className="gap-inline">{history.length?history.map(item=><View key={item.id} className="rounded-control bg-secondary p-item gap-inline"><Text className={note}>{new Date(item.value.proposal.checkedAt).toLocaleString("es-CL")}</Text>{item.value.question?<Text className="font-semibold">{item.value.question}</Text>:null}<Text>{item.value.proposal.reply}</Text></View>):<Text className={note}>No hay consultas guardadas para esta ficha.</Text>}{nextBefore!==null?<Button variant="ghost" disabled={disabled} onPress={()=>void loadHistory(true)}>Ver anteriores</Button>:null}</View>:null}
      {last?<View className="gap-inline rounded-control bg-secondary p-item">
        <Text className="font-bold">Propuesta · {last.proposal.model.provider}/{last.proposal.model.id}</Text>
        <Text>{last.proposal.reply}</Text><Text className={note}>{last.proposal.uncertainty||"La IA no indicó incertidumbre; requiere comprobación independiente."}</Text>
        <Text className={note}>{last.proposal.sourceStatus==="checked"?"Consulta externa por ID: AniList respondió.":last.proposal.sourceStatus==="unavailable"?"AniList no respondió; solo se usaron datos enviados desde la ficha.":"Sin consulta externa para esta tarea."}</Text>
        <Text className={note}>{last.sourceLabels.length?`Datos de entrada citados: ${last.sourceLabels.join(", ")}`:"Sin evidencia de entrada citada."}</Text>
        <Text className={note}>{`Consulta: ${new Date(last.proposal.checkedAt).toLocaleString("es-CL")} · ${last.proposal.remaining} intentos diarios restantes según las cuotas del servicio al responder.`}</Text>
        {pending?<><Text className={note}>Esta propuesta aún está solo en este teléfono. Sincronízala antes de continuar o borrarla.</Text>{last.receipt?<Button variant="tinted" disabled={disabled} onPress={()=>void sync()}>Sincronizar propuesta (sin gastar intentos de IA)</Button>:<Text className={note}>No hay comprobante de sincronización disponible.</Text>}</>:null}
        <Button variant="ghost" disabled={disabled} onPress={()=>void erase()}>{busy==="erase"?"Borrando…":"Borrar propuesta guardada"}</Button>
      </View>:null}
    </>:null}
  </View>;
}

