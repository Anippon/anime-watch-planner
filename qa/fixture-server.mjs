// Server for synthetic QA only. No credentials, external APIs or real account writes.\nimport { state } from "./fixture-state.mjs";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve(process.argv[2] ?? "expo/dist");
const port = Number(process.env.QA_PORT ?? 4174);
const state = { version: 1, series: [], films: [], watched: {}, settings: {
  weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 1
}, lastSeasonCheck: null, personalPreferences: {} };
const mime = { ".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".svg":"image/svg+xml", ".woff2":"font/woff2", ".ttf":"font/ttf", ".jpg":"image/jpeg", ".wasm":"application/wasm" };
createServer(async (req,res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, API-Version, App-Version, App-Platform, App-Env");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  const json=(status,value)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(value));};
  if(req.method==="OPTIONS"){res.writeHead(204);res.end();return;}
  if(req.method!=="GET" || req.headers.authorization){json(403,{error:"QA_READ_ONLY"});return;}
  if(path==="/api/public/starter"){json(200,{state});return;}
  if(path==="/api/public/version"){json(200,{allowed:true,updateAvailable:false});return;}
  if(path==="/healthz"){json(200,{ok:true});return;}
  if(path.startsWith("/api/")){json(404,{error:"QA_UNMOCKED_ENDPOINT"});return;}
  try {
    const file = resolve(root, "."+decodeURIComponent(path));
    if(file!==root && !file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    let target=file;
    let present=false;
    try{present=(await stat(file)).isFile();}catch{}
    if(!present && !extname(path))target=resolve(root,"index.html");
    const data=await readFile(target);
    res.writeHead(200,{"Content-Type":mime[extname(target)]??"application/octet-stream"});res.end(data);
  }catch{res.writeHead(404);res.end();}
}).listen(port,"127.0.0.1",()=>console.log("QA fixture ready on "+port));
