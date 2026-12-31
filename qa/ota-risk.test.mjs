import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, changesBetween, publishedSource } from "./ota-risk.mjs";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const change = (path,status="M") => ({path,status});
test("notes and roadmap only",()=>assert.equal(classify([change("ROADMAP.md"),change("expo/ota-history.json")]).level,0));
test("visual allowlist",()=>assert.equal(classify([change("expo/assets/service-logos/netflix.png"),change("expo/components/ui/Button.tsx")]).level,1));
test("calendar and catalog",()=>assert.equal(classify([change("expo/app/index.tsx"),change("expo/app/serie/[id].tsx")]).level,2));
test("critical and unknown dominate all lower risks",()=>{
 for (const path of ["expo/lib/sync.ts","expo/app/cuenta.tsx","expo/lib/app-store.tsx","expo/lib/agent-client.ts","expo/lib/app-update.ts","expo/package.json","expo/components/ui/GlassButton.android.tsx","src/lib/schedule.ts","agent/src/index.mjs",".github/workflows/ota-publish.yml","new.ts"]) {
   assert.equal(classify([change("expo/ota-history.json"),change(path)]).level,3,path);
 }
});
test("deletion or rename of app files never gets low risk",()=>{
 for (const status of ["D","R100","T"]) assert.equal(classify([change("expo/components/ui/Button.tsx",status)]).level,3);
});
test("real git range includes changes before the notes commit",()=>{
 const dir=mkdtempSync(join(tmpdir(),"ota-risk-")); const old=process.cwd();
 try {
  process.chdir(dir);
  const git=(...args)=>execFileSync("git",args,{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
  git("init"); git("config","user.name","QA"); git("config","user.email","qa@example.invalid");
  writeFileSync("README.md","base"); git("add",".");git("commit","-m","base");const base=git("rev-parse","HEAD");
  writeFileSync("critical.ts","logic");git("add",".");git("commit","-m","logic");
  writeFileSync("README.md","notes");git("add",".");git("commit","-m","notes");
  assert.equal(classify(changesBetween(base,git("rev-parse","HEAD"))).level,3);
  assert.deepEqual(changesBetween(base,base),[]);
 } finally {process.chdir(old);rmSync(dir,{recursive:true,force:true});}
});

test("published baseline requires valid signature, runtime and source commit", async ()=>{
 const dir=mkdtempSync(join(tmpdir(),"ota-signed-"));
 const original=globalThis.fetch;
 try {
  const key=join(dir,"key.pem"),cert=join(dir,"cert.pem");
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=test","-keyout",key,"-out",cert],{stdio:"ignore"});
  const source="a".repeat(40),runtime="runtime-1";
  const signed=(manifest,tamper=false)=>{
    const body=JSON.stringify(manifest);
    const sig=execFileSync("openssl",["dgst","-sha256","-sign",key],{input:body}).toString("base64");
    globalThis.fetch=async()=>new Response(tamper?body+" ":body,{headers:{"expo-signature":`sig="${sig}", keyid="main", alg="rsa-v1_5-sha256"`}});
  };
  const valid={runtimeVersion:runtime,metadata:{awpSourceCommit:source}};
  signed(valid);
  assert.equal(await publishedSource("https://example.invalid",runtime,readFileSync(cert)),source);
  signed(valid,true);
  await assert.rejects(publishedSource("https://example.invalid",runtime,readFileSync(cert)),/signature invalid/);
  signed({...valid,metadata:{}});
  await assert.rejects(publishedSource("https://example.invalid",runtime,readFileSync(cert)),/No verified source/);
  signed({...valid,runtimeVersion:"other"});
  await assert.rejects(publishedSource("https://example.invalid",runtime,readFileSync(cert)),/No verified source/);
 } finally {globalThis.fetch=original;rmSync(dir,{recursive:true,force:true});}
});
