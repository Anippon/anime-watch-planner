import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";
import { AGENT_ORIGIN, probeAgent, askAgent, disconnectAgent, forgetProposal, lastProposal, readPair, refreshAgentConfig, savePair, savedAgentConfig, type AgentConfig, type AgentProposal, type AgentTask, type AgentWork, type SavedProposal } from "@/lib/agent-client";
import { createAgentActionGate } from "@/lib/agent-protocol";
const note="text-[13px] text-muted-foreground";
const routerDiagnostic:Record<string,string>={"not-configured":"Falta configurar la clave","catalogue-received":"Catálogo recibido","no-eligible-free-models":"No se encontraron modelos con precio cero verificado","http-401":"Clave rechazada","http-403":"Acceso rechazado","http-429":"Límite del proveedor","timeout":"Tiempo de espera agotado","runtime-invocation":"Error de conexión del servidor","network-type-error":"Error de conexión del servidor","network-error":"Error de conexión del servidor","catalogue-unreachable":"Catálogo inaccesible","invalid-catalogue":"Catálogo inválido","invalid-json":"Catálogo inválido","redirect-refused":"Redirección fuera de la API autorizada","runtime-function":"Error de conexión del servidor"};
const inputClass="rounded-control bg-secondary px-3 py-3 min-h-[44px]";
const message=(e:unknown)=>e instanceof Error?e.message:"No se pudo completar la consulta.";
export function AgentPanel(){
  const colors=useThemeColors();
  type Action="refresh"|"probe"|"unlink"|"pair";
  const [token,setToken]=useState(""),[config,setConfig]=useState<AgentConfig>(),[paired,setPaired]=useState(false),[busy,setBusy]=useState<Action|null>(null),[initializing,setInitializing]=useState(Platform.OS!=="web"),[status,setStatus]=useState(""),[probe,setProbe]=useState<AgentProposal>();
  const gate=useRef(createAgentActionGate()).current;
  const run=async(kind:Action,action:()=>Promise<void>)=>{
    const ticket=gate.start();if(!ticket)return;
    setBusy(kind);setStatus("");
    try{await action();}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}
  };
  useEffect(()=>{
    if(Platform.OS==="web")return;
    let active=true;
    void (async()=>{
      try{
        const p=await readPair();
        if(!active)return;
        if(!p){setInitializing(false);return;}
        const cached=await savedAgentConfig();
        if(!active)return;
        if(cached)setConfig(cached);
        setPaired(true);setInitializing(false);
        // Automatic and manual refresh share the same lock, so a cold start
        // cannot issue two catalogue reads or overwrite a newer response.
        await run("refresh",async()=>{
          try{const fresh=await refreshAgentConfig();if(active){setConfig(fresh);setStatus("Catálogo actualizado.");}}
          catch(e){if(active)setStatus(message(e));}
        });
      }catch(e){if(active){setInitializing(false);setStatus(message(e));}}
    })();
    return()=>{active=false;};
  },[]);
  const disabled=initializing||busy!==null;
  const actionStatus=busy==="refresh"?"Actualizando catálogo de modelos…":busy==="probe"?"Consultando la IA; puede tardar si un proveedor no responde…":busy==="unlink"?"Desvinculando servicio…":busy==="pair"?"Comprobando código de vinculación…":"";
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">IA integrada</Text>
    <Text className={note}>Servicio privado opcional. Los modelos y límites pueden cambiar desde el servidor sin instalar otro APK. La IA genera propuestas; no altera tu biblioteca ni sustituye MAL o la traducción local.</Text>
    {Platform.OS==="web"?<Text className={note}>Vinculación disponible únicamente en la app instalada.</Text>:<>
      {initializing?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Text className={note}>Comprobando vinculación guardada…</Text></View>:paired?<>
        <Text className="font-semibold">Servicio vinculado</Text><Text className={note}>{AGENT_ORIGIN}</Text>
        <Button disabled={disabled} accessibilityState={{disabled,busy:busy==="refresh"}} onPress={()=>void run("refresh",async()=>{setConfig(await refreshAgentConfig());setStatus("Catálogo actualizado.");})}>{busy==="refresh"?"Actualizando modelos…":"Actualizar modelos"}</Button>
        <Button variant="tinted" disabled={disabled||!config?.models.length} accessibilityState={{disabled:disabled||!config?.models.length,busy:busy==="probe"}} onPress={()=>void run("probe",async()=>{setProbe(undefined);const result=await probeAgent();setProbe(result);setStatus("El servidor respondió con una inferencia real.");})}>{busy==="probe"?"Probando respuesta de IA…":"Probar respuesta de IA"}</Button>
        {probe?<View className="rounded-control bg-secondary gap-inline p-item"><Text className="font-semibold">{probe.model.provider} · {probe.model.id}</Text><Text>{probe.reply}</Text><Text className={note}>{`${probe.remaining} intentos diarios restantes según las cuotas del servicio`}</Text></View>:null}
        <Button variant="ghost" disabled={disabled} accessibilityState={{disabled,busy:busy==="unlink"}} onPress={()=>void run("unlink",async()=>{await disconnectAgent();setPaired(false);setToken("");setConfig(undefined);setProbe(undefined);setStatus("Servicio desvinculado. Las propuestas guardadas en fichas se conservan.");})}>{busy==="unlink"?"Desvinculando…":"Desvincular"}</Button>
      </>:<>
        <Text className={note}>Servidor privado ya configurado. Introduce solo el código de vinculación que guardaste en Cloudflare; no pegues claves de proveedores.</Text>
        <Text className={note}>{AGENT_ORIGIN}</Text>
        <TextInput className={inputClass} style={{color:colors.foreground}} editable={!disabled} accessibilityLabel="Código privado de vinculación" placeholder="Código privado" placeholderTextColor="#888" secureTextEntry autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken}/>
        <Button disabled={disabled||!token} accessibilityState={{disabled:disabled||!token,busy:busy==="pair"}} onPress={()=>void run("pair",async()=>{const c=await savePair(AGENT_ORIGIN,token);setConfig(c);setToken("");setPaired(true);setStatus("Servicio vinculado.");})}>{busy==="pair"?"Comprobando código…":"Comprobar y vincular"}</Button>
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
  const colors=useThemeColors(); const [available,setAvailable]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState<AgentTask|"erase"|null>(null),[status,setStatus]=useState(""),[question,setQuestion]=useState(""),[last,setLast]=useState<SavedProposal>();
  useEffect(()=>{if(Platform.OS==="web")return;let active=true;void readPair().then(p=>{if(active)setAvailable(!!p);},()=>{});void lastProposal(work).then(p=>{if(active)setLast(p);});return()=>{active=false;};},[work.adaptation,work.ids.mal,work.ids.anilist]);
  const gate=useRef(createAgentActionGate()).current;
  const run=async(task:AgentTask,text:string)=>{const ticket=gate.start();if(!ticket)return;setBusy(task);setStatus("");try{const r=await askAgent(work,task,text);setLast(r.saved);setStatus(r.persisted?"Propuesta guardada localmente.":"Propuesta recibida; no se pudo guardar en el teléfono.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const erase=async()=>{const ticket=gate.start();if(!ticket)return;setBusy("erase");setStatus("");try{await forgetProposal(work);setLast(undefined);setStatus("Propuesta borrada.");}catch(e){setStatus(message(e));}finally{if(gate.finish(ticket))setBusy(null);}};
  const disabled=busy!==null;
  if(!available&&!last)return null;
  const exact=!!(work.ids.mal||work.ids.anilist);
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">Asistente de esta ficha</Text>
    <Text className={note}>{work.adaptation}{work.ids.mal?` · MAL ${work.ids.mal}`:""}{work.ids.anilist?` · AniList ${work.ids.anilist}`:""}</Text>
    <Button variant="tinted" onPress={()=>setOpen(v=>!v)}>{open?"Ocultar asistente":"Consultar IA"}</Button>
    {open?<>
      <Text className={note}>Solo se envían los datos públicos de esta adaptación y la consulta que escribas. Puede consultar la ficha pública de AniList por ID; no tiene búsqueda web abierta ni acceso a tu calendario. Contrasta las propuestas con la fuente.</Text>
      {!exact?<Text className={note}>Falta identificar esta adaptación. No se enviará la ficha de la temporada anterior.</Text>:null}
      <Button disabled={!available||!exact||disabled} onPress={()=>void run("audit","Revisa inconsistencias en los datos de esta ficha: identidad, formato, episodios, canciones e imágenes. Señala qué falta comprobar; no inventes datos.")}>{busy==="audit"?"Revisando metadatos…":"Revisar metadatos"}</Button>
      {work.synopsis?<Button variant="tinted" disabled={!available||!exact||disabled} onPress={()=>void run("translate",work.synopsis!)}>{busy==="translate"?"Preparando traducción…":"Proponer otra traducción"}</Button>:null}
      <TextInput className={inputClass} style={{color:colors.foreground}} placeholder="Consulta sobre esta adaptación" placeholderTextColor="#888" accessibilityLabel="Pregunta sobre el anime" value={question} onChangeText={setQuestion} multiline maxLength={1000}/>
      <Button variant="tinted" disabled={!available||!exact||disabled||!question.trim()} onPress={()=>void run("question",question)}>{busy==="question"?"Consultando…":"Preguntar"}</Button>
      {busy?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Text className={note} accessibilityLiveRegion="polite">{busy==="erase"?"Borrando propuesta…":"Consultando modelos gratuitos…"}</Text></View>:null}
      {status?<Text accessibilityRole="alert" className={note}>{status}</Text>:null}
      {last?<View className="gap-inline rounded-control bg-secondary p-item">
        <Text className="font-bold">Propuesta · {last.proposal.model.provider}/{last.proposal.model.id}</Text>
        <Text>{last.proposal.reply}</Text><Text className={note}>{last.proposal.uncertainty||"La IA no indicó incertidumbre; requiere comprobación independiente."}</Text>
        <Text className={note}>{last.proposal.sourceStatus==="checked"?"Consulta externa por ID: AniList respondió.":last.proposal.sourceStatus==="unavailable"?"AniList no respondió; solo se usaron datos enviados desde la ficha.":"Sin consulta externa para esta tarea."}</Text>
        <Text className={note}>{last.sourceLabels.length?`Datos de entrada citados: ${last.sourceLabels.join(", ")}`:"Sin evidencia de entrada citada."}</Text>
        <Text className={note}>{`Consulta: ${new Date(last.proposal.checkedAt).toLocaleString("es-CL")} · ${last.proposal.remaining} intentos diarios restantes según las cuotas del servicio al responder.`}</Text>
        <Button variant="ghost" disabled={disabled} onPress={()=>void erase()}>{busy==="erase"?"Borrando…":"Borrar propuesta guardada"}</Button>
      </View>:null}
    </>:null}
  </View>;
}

