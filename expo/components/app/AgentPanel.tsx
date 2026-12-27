import { useEffect, useState } from "react";
import { Platform, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";
import { AGENT_ORIGIN, probeAgent, askAgent, disconnectAgent, forgetProposal, lastProposal, readPair, refreshAgentConfig, savePair, savedAgentConfig, type AgentConfig, type AgentProposal, type AgentTask, type AgentWork, type SavedProposal } from "@/lib/agent-client";
const note="text-[13px] text-muted-foreground";
const routerDiagnostic:Record<string,string>={"not-configured":"Falta configurar la clave","catalogue-received":"Catálogo recibido","no-eligible-free-models":"No se encontraron modelos con precio cero verificado","http-401":"Clave rechazada","http-403":"Acceso rechazado","http-429":"Límite del proveedor","timeout":"Tiempo de espera agotado","runtime-invocation":"Error de conexión del servidor","network-type-error":"Error de conexión del servidor","network-error":"Error de conexión del servidor","catalogue-unreachable":"Catálogo inaccesible","invalid-catalogue":"Catálogo inválido","redirect-refused":"Redirección rechazada","runtime-function":"Error de conexión del servidor"};
const inputClass="rounded-control bg-secondary px-3 py-3 min-h-[44px]";
const message=(e:unknown)=>e instanceof Error?e.message:"No se pudo completar la consulta.";
export function AgentPanel(){
  const colors=useThemeColors();
  const [token,setToken]=useState(""),[config,setConfig]=useState<AgentConfig>(),[paired,setPaired]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[probe,setProbe]=useState<AgentProposal>();
  const run=async(action:()=>Promise<void>)=>{setBusy(true);setStatus("");try{await action();}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  useEffect(()=>{if(Platform.OS==="web")return;let active=true;void readPair().then(async p=>{if(!active||!p)return;setPaired(true);const cached=await savedAgentConfig();if(active&&cached)setConfig(cached);try{const fresh=await refreshAgentConfig();if(active)setConfig(fresh);}catch(e){if(active)setStatus(message(e));}},e=>{if(active)setStatus(message(e));});return()=>{active=false;};},[]);
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">IA integrada</Text>
    <Text className={note}>Servicio privado opcional. Los modelos y límites pueden cambiar desde el servidor sin instalar otro APK. La IA genera propuestas; no altera tu biblioteca ni sustituye MAL o la traducción local.</Text>
    {Platform.OS==="web"?<Text className={note}>Vinculación disponible únicamente en la app instalada.</Text>:<>
      {paired?<>
        <Text className="font-semibold">Servicio vinculado</Text><Text className={note}>{AGENT_ORIGIN}</Text>
        <Button disabled={busy} onPress={()=>void run(async()=>{setConfig(await refreshAgentConfig());setStatus("Catálogo actualizado.");})}>Actualizar modelos</Button>
        <Button variant="tinted" disabled={busy||!config?.models.length} onPress={()=>void run(async()=>{setProbe(undefined);const result=await probeAgent();setProbe(result);setStatus("El servidor respondió con una inferencia real.");})}>Probar respuesta de IA</Button>
        {probe?<View className="rounded-control bg-secondary gap-inline p-item"><Text className="font-semibold">{probe.model.provider} · {probe.model.id}</Text><Text>{probe.reply}</Text><Text className={note}>{`${probe.remaining} intentos diarios restantes según las cuotas del servicio`}</Text></View>:null}
        <Button variant="ghost" disabled={busy} onPress={()=>void run(async()=>{await disconnectAgent();setPaired(false);setToken("");setConfig(undefined);setProbe(undefined);setStatus("Servicio desvinculado. Las propuestas guardadas en fichas se conservan.");})}>Desvincular</Button>
      </>:<>
        <Text className={note}>Servidor privado ya configurado. Introduce solo el código de vinculación que guardaste en Cloudflare; no pegues claves de proveedores.</Text>
        <Text className={note}>{AGENT_ORIGIN}</Text>
        <TextInput className={inputClass} style={{color:colors.foreground}} accessibilityLabel="Código privado de vinculación" placeholder="Código privado" placeholderTextColor="#888" secureTextEntry autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken}/>
        <Button disabled={busy||!token} onPress={()=>void run(async()=>{const c=await savePair(AGENT_ORIGIN,token);setConfig(c);setToken("");setPaired(true);setStatus("Servicio vinculado.");})}>Comprobar y vincular</Button>
      </>}
      {config?<>
        <Text className="font-semibold">{config.models.length} modelos habilitados · hasta {config.dailyLimit.toLocaleString("es-CL")} intentos diarios combinados</Text>
        <Text className={note}>{`Última consulta: ${new Date(config.checkedAt).toLocaleString("es-CL")} · cada intento de modelo consume cuota; el límite real del proveedor puede ser menor.`}</Text>
        {config.providers.map(provider=>{const count=config.models.filter(m=>m.provider===provider).length;const quota=config.quotaByProvider?.find(q=>q.provider===provider);return <Text key={provider} className={note}>{provider}: {count?`${count} modelos ${provider==="openrouter"?"con precio cero comprobado":"confirmados por el propietario"}`:"sin modelos habilitados"}{quota? ` · hasta ${quota.daily.toLocaleString("es-CL")}/día`:""}</Text>;})}
        {config.minuteLimit!==undefined?<Text className={note}>Protección del servicio: hasta {config.minuteLimit} intentos por minuto. Si se agota un proveedor, se intenta otro disponible.</Text>:null}
        {config.openrouterDiagnostic?<Text className={note}>OpenRouter: {routerDiagnostic[config.openrouterDiagnostic]??"No se pudo comprobar el catálogo"}</Text>:null}
        {config.models.slice(0,50).map(m=><Text key={`${m.provider}/${m.id}`} className={note}>{m.provider} · {m.label}</Text>)}
        {config.models.length>50?<Text className={note}>Se muestran los primeros 50; las consultas pueden usar los demás.</Text>:null}
      </>:null}
      {busy?<Text className={note}>Conectando…</Text>:null}{status?<Text accessibilityRole="alert" className={note}>{status}</Text>:null}
    </>}
  </View>;
}
export function AgentWorkPanel({work}:{work:AgentWork}){
  const colors=useThemeColors(); const [available,setAvailable]=useState(false),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[question,setQuestion]=useState(""),[last,setLast]=useState<SavedProposal>();
  useEffect(()=>{if(Platform.OS==="web")return;let active=true;void readPair().then(p=>{if(active)setAvailable(!!p);},()=>{});void lastProposal(work).then(p=>{if(active)setLast(p);});return()=>{active=false;};},[work.adaptation,work.ids.mal,work.ids.anilist]);
  const run=async(task:AgentTask,text:string)=>{setBusy(true);setStatus("");try{const r=await askAgent(work,task,text);setLast(r.saved);setStatus(r.persisted?"Propuesta guardada localmente.":"Propuesta recibida; no se pudo guardar en el teléfono.");}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  if(!available&&!last)return null;
  const exact=!!(work.ids.mal||work.ids.anilist);
  return <View className="gap-item rounded-card bg-card p-inset">
    <Text className="text-[17px] font-bold">Asistente de esta ficha</Text>
    <Text className={note}>{work.adaptation}{work.ids.mal?` · MAL ${work.ids.mal}`:""}{work.ids.anilist?` · AniList ${work.ids.anilist}`:""}</Text>
    <Button variant="tinted" onPress={()=>setOpen(v=>!v)}>{open?"Ocultar asistente":"Consultar IA"}</Button>
    {open?<>
      <Text className={note}>Solo se envían los datos públicos de esta adaptación y la consulta que escribas. Puede consultar la ficha pública de AniList por ID; no tiene búsqueda web abierta ni acceso a tu calendario. Contrasta las propuestas con la fuente.</Text>
      {!exact?<Text className={note}>Falta identificar esta adaptación. No se enviará la ficha de la temporada anterior.</Text>:null}
      <Button disabled={!available||!exact||busy} onPress={()=>void run("audit","Revisa inconsistencias en los datos de esta ficha: identidad, formato, episodios, canciones e imágenes. Señala qué falta comprobar; no inventes datos.")}>Revisar metadatos</Button>
      {work.synopsis?<Button variant="tinted" disabled={!available||!exact||busy} onPress={()=>void run("translate",work.synopsis!)}>Proponer otra traducción</Button>:null}
      <TextInput className={inputClass} style={{color:colors.foreground}} placeholder="Consulta sobre esta adaptación" placeholderTextColor="#888" accessibilityLabel="Pregunta sobre el anime" value={question} onChangeText={setQuestion} multiline maxLength={1000}/>
      <Button variant="tinted" disabled={!available||!exact||busy||!question.trim()} onPress={()=>void run("question",question)}>Preguntar</Button>
      {busy?<Text className={note}>Consultando modelos gratuitos…</Text>:null}
      {status?<Text accessibilityRole="alert" className={note}>{status}</Text>:null}
      {last?<View className="gap-inline rounded-control bg-secondary p-item">
        <Text className="font-bold">Propuesta · {last.proposal.model.provider}/{last.proposal.model.id}</Text>
        <Text>{last.proposal.reply}</Text><Text className={note}>{last.proposal.uncertainty||"La IA no indicó incertidumbre; requiere comprobación independiente."}</Text>
        <Text className={note}>{last.proposal.sourceStatus==="checked"?"Consulta externa por ID: AniList respondió.":last.proposal.sourceStatus==="unavailable"?"AniList no respondió; solo se usaron datos enviados desde la ficha.":"Sin consulta externa para esta tarea."}</Text>
        <Text className={note}>{last.sourceLabels.length?`Datos de entrada citados: ${last.sourceLabels.join(", ")}`:"Sin evidencia de entrada citada."}</Text>
        <Text className={note}>{`Consulta: ${new Date(last.proposal.checkedAt).toLocaleString("es-CL")} · ${last.proposal.remaining} intentos diarios restantes según las cuotas del servicio al responder.`}</Text>
        <Button variant="ghost" disabled={busy} onPress={()=>void forgetProposal(work).then(()=>setLast(undefined),e=>setStatus(message(e)))}>Borrar propuesta guardada</Button>
      </View>:null}
    </>:null}
  </View>;
}

