// Run against Expo's actual exported web bundle, not a substitute UI.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const out = process.env.QA_EVIDENCE || "qa-results/web";
const base = "http://127.0.0.1:4174";
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"es-CL"});
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 // Never contact production or a live AI; only the fake read-only server.
 await context.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
 await context.tracing.start({screenshots:true,snapshots:true,sources:false});
 const visible=async loc=>loc.waitFor({state:"visible",timeout:5000});
 const button=name=>page.getByRole("button",{name,exact:true});
 const tab=name=>page.getByRole("tab",{name,exact:true});
 const txt=text=>page.getByText(text,{exact:true});
 const snap=name=>page.screenshot({path:out+"/"+name+".png",fullPage:true});
 const steps=[];
 try{
   await page.goto(base,{waitUntil:"domcontentloaded"});
   await visible(button("Iniciar sesión")); await visible(button("Seguir sin cuenta")); await snap("01-welcome");
   await button("Iniciar sesión").click(); await visible(txt("El inicio de sesión no está disponible en esta versión de la app."));
   steps.push("Unconfigured login shows actionable error after one tap");
   await button("Seguir sin cuenta").click();
   await visible(txt("Tu semana de anime")); await visible(tab("Calendario")); await snap("02-calendar");
   steps.push("Guest opens calendar after one tap");
   const range=page.getByText(/\d{1,2}[^\n]* – \d{1,2}/).first();
   // Assert the visible date changes; avoid accepting a button click alone.
   const week=await range.innerText({timeout:5000});
   await button("Semana siguiente").click();
   await page.getByText(week,{exact:true}).waitFor({state:"hidden",timeout:5000});
   assert.notEqual(await range.innerText(),week);
   await button("Hoy").click(); await visible(page.getByText(week,{exact:true}));
   steps.push("Week navigation changes visible range and Hoy restores it");
   await tab("Banca").click(); await visible(button("Explorar catálogo")); await snap("03-banca");
   await tab("Pendientes").click(); await visible(button("Ponerme al día"));
   await tab("Colección").click(); await visible(txt("Películas, OVA, ONA y especiales"));
   await tab("Catálogo").click(); await visible(button("Por personajes")); await snap("04-catalog");
   await button("Por personajes").click(); await visible(page.getByLabel("Buscar anime por personajes"));
   await button("Por título").click(); await visible(page.getByLabel("Buscar anime por título"));
   steps.push("All main tabs and both catalog search modes respond");
   await tab("Ajustes").click(); await visible(txt("Sin cuenta")); await visible(txt("Cupo por día")); await snap("05-settings");
   await tab("Calendario").click();
   // Expo Router may keep a previous calendar DOM mounted. Check the selected
   // accessible tab and progressbar of the active screen, not duplicate text.
   await visible(page.getByRole("tab",{name:"Calendario",selected:true,exact:true}));
   await visible(page.getByRole("progressbar",{name:"Avance del día",exact:true}));
   await page.reload({waitUntil:"domcontentloaded"});
   await visible(page.getByRole("tab",{name:"Calendario",selected:true,exact:true}));
   await visible(page.getByRole("progressbar",{name:"Avance del día",exact:true}));
   assert.equal(await button("Seguir sin cuenta").count(),0);
   steps.push("Guest session survives reload");
   assert.deepEqual(errors,[],"Uncaught JS errors");
   console.log(steps.join("\n"));
   fs.writeFileSync(out+"/result.json",JSON.stringify({status:"pass",steps,errors},null,2));
 }catch(e){
   fs.writeFileSync(out+"/result.json",JSON.stringify({status:"fail",steps,errors,error:String(e)},null,2));
   await snap("failure").catch(()=>{}); throw e;
 }finally{
   await context.tracing.stop({path:out+"/trace.zip"}).catch(()=>{});
   await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
