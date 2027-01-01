// The owner-operated agent verifies Lovable's native access token with the
// project's own backend. Only the verified opaque user ID scopes storage.
// No Google email, master pairing code or provider key is persisted here.
const accountId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
export function accountError(code,status){return {code,status};}
export async function accountIdentity(req,env,fetcher){
  const expected=req.headers.get('X-Agent-Account');
  const token=req.headers.get('Authorization')||'';
  if(!accountId(expected)||!/^Bearer \S{1,8192}$/.test(token))return accountError('ACCOUNT_AUTH_REQUIRED',401);
  let url;
  try{url=new URL(env.LOVABLE_IDENTITY_URL);}
  catch{return accountError('ACCOUNT_NOT_CONFIGURED',503);}
  if(url.protocol!=='https:'||!url.hostname.endsWith('.lovable.app')||url.username||url.password||url.port||
     url.pathname!=='/api/public/agent-identity'||url.search||url.hash)return accountError('ACCOUNT_NOT_CONFIGURED',503);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    // Workers rechaza redirect:"error" sin el flag fetch_redirect_error; "manual" nunca sigue la redirección y se rechaza abajo.
  try{
    const r=await fetcher(url.href,{method:'GET',headers:{Authorization:token,Accept:'application/json','API-Version':'1'},redirect:'manual',signal:controller.signal});
    if(r.redirected||(r.status>=300&&r.status<400))return accountError('ACCOUNT_UNAVAILABLE',503);
    if(r.status===401||r.status===403)return accountError('ACCOUNT_AUTH_REQUIRED',401);
    if(!r.ok)return accountError('ACCOUNT_UNAVAILABLE',503);
    const identity=await r.json();
    if(!accountId(identity?.userId)||identity.userId!==expected)return accountError('ACCOUNT_AUTH_REQUIRED',401);
    return {userId:identity.userId};
  }catch{return accountError('ACCOUNT_UNAVAILABLE',503);}
  finally{clearTimeout(timer);}
}
export function proposalKey(ids,adaptation){
  if(!ids||typeof adaptation!=='string'||!adaptation.trim()||adaptation.length>300)return null;
  const valid=n=>Number.isSafeInteger(n)&&n>=1&&n<=2147483647;
  if((ids.mal!==undefined&&!valid(ids.mal))||(ids.anilist!==undefined&&!valid(ids.anilist))||(!valid(ids.mal)&&!valid(ids.anilist)))return null;
  return 'agent:proposal:v1:'+(ids.mal??0)+':'+(ids.anilist??0)+':'+encodeURIComponent(adaptation);
}
export function validProposalKey(key){
  if(typeof key!=='string'||key.length>3000)return false;
  const m=/^agent:proposal:v1:(\d+):(\d+):(.+)$/.exec(key);
  if(!m)return false;
  try{return proposalKey({...(Number(m[1])?{mal:Number(m[1])}:{}),...(Number(m[2])?{anilist:Number(m[2])}:{})},decodeURIComponent(m[3]))===key;}
  catch{return false;}
}
// Receipt authenticates a model result for retry without another inference.
async function receiptKey(env) {
  if(typeof env.AGENT_ACCESS_TOKEN!=='string'||env.AGENT_ACCESS_TOKEN.length<32)throw Error('ACCOUNT_NOT_READY');
  return crypto.subtle.importKey('raw',new TextEncoder().encode(env.AGENT_ACCESS_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
const receiptBytes=(owner,key,id,value)=>new TextEncoder().encode(JSON.stringify(['awp-proposal-v1',owner,key,id,value]));
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export async function signedProposal(env,owner,key,id,value) {
  const sig=await crypto.subtle.sign('HMAC',await receiptKey(env),receiptBytes(owner,key,id,value));
  return {id,value,signature:Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,'0')).join('')};
}
export async function validateReceipt(env,owner,key,r) {
  if(!r||!validId(r.id)||!r.value||typeof r.value!=='object'||typeof r.signature!=='string'||! /^[a-f0-9]{64}$/.test(r.signature))return false;
  try{
    return await crypto.subtle.verify('HMAC',await receiptKey(env),Uint8Array.from(r.signature.match(/../g),b=>parseInt(b,16)),receiptBytes(owner,key,r.id,r.value));
  }catch{return false;}
}
export async function accountStorage(env,identity,operation,payload={}){
  if(!env.QUOTA||!accountId(identity.userId))throw Error('ACCOUNT_NOT_READY');
  // Separate durable instances; the owner-global quota instance stays untouched.
  const stub=env.QUOTA.get(env.QUOTA.idFromName('account-v1:'+identity.userId));
  const r=await stub.fetch('https://internal/account/'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok)throw Error('ACCOUNT_NOT_READY');
  return r.json();
}
// Internal-only durable operation. Worker verifies identity and linking code
// before invoking it; there is no external route to the Durable Object.
export function accountOperation(storage,operation,payload){
  return storage.transactionSync(()=>{
    const sql=storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS account_link (id INTEGER PRIMARY KEY, linked INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS account_proposals (seq INTEGER PRIMARY KEY AUTOINCREMENT, work_key TEXT NOT NULL, request_id TEXT NOT NULL UNIQUE, value TEXT NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS account_proposals_work ON account_proposals(work_key, seq)');
    sql.exec('CREATE TABLE IF NOT EXISTS account_proposal_deletions (work_key TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL)');
    const linked=sql.exec('SELECT linked FROM account_link WHERE id=1').toArray()[0]?.linked===1;
    switch(operation){
      case 'status':return {linked};
      case 'link':
        sql.exec('INSERT INTO account_link(id,linked) VALUES(1,1) ON CONFLICT(id) DO UPDATE SET linked=1');
        return {linked:true};
      case 'unlink':
        sql.exec('INSERT INTO account_link(id,linked) VALUES(1,0) ON CONFLICT(id) DO UPDATE SET linked=0');
        return {linked:false};
      case 'put':{
        if(!linked)return {linked:false,persisted:false};
        if(!validProposalKey(payload?.key)||!validId(payload.id)||!payload.value||typeof payload.value!=='object')throw Error('INVALID_PROPOSAL');
        const encoded=JSON.stringify(payload.value);
        if(new TextEncoder().encode(encoded).length>24000)throw Error('INVALID_PROPOSAL');
        const deleted=sql.exec('SELECT deleted_at FROM account_proposal_deletions WHERE work_key=?',payload.key).toArray()[0];
        if(deleted && Date.parse(payload.value?.proposal?.checkedAt)<=deleted.deleted_at)return {persisted:false,deleted:true};
        sql.exec('INSERT OR IGNORE INTO account_proposals(work_key,request_id,value) VALUES(?,?,?)',payload.key,payload.id,encoded);
        return {linked:true,persisted:true};
      }
      case 'latest':{
        if(!validProposalKey(payload?.key))throw Error('INVALID_PROPOSAL');
        const row=sql.exec('SELECT value FROM account_proposals WHERE work_key=? ORDER BY seq DESC LIMIT 1',payload.key).toArray()[0];
        return {value:row?JSON.parse(row.value):null};
      }
      case 'history':{
        if(!validProposalKey(payload?.key)||!Number.isSafeInteger(payload.before)||payload.before<1)throw Error('INVALID_PROPOSAL');
        const rows=sql.exec('SELECT seq,value FROM account_proposals WHERE work_key=? AND seq<? ORDER BY seq DESC LIMIT 25',payload.key,payload.before).toArray();
        return {items:rows.map(row=>({id:row.seq,value:JSON.parse(row.value)})),nextBefore:rows.length===25?rows[24].seq:null};
      }
      case 'delete':
        if(!validProposalKey(payload?.key))throw Error('INVALID_PROPOSAL');
        sql.exec('DELETE FROM account_proposals WHERE work_key=?',payload.key);
        sql.exec('INSERT INTO account_proposal_deletions(work_key,deleted_at) VALUES(?,?) ON CONFLICT(work_key) DO UPDATE SET deleted_at=excluded.deleted_at',payload.key,Date.now());
        return {deleted:true};
      default:throw Error('INVALID_OPERATION');
    }
  });
}
