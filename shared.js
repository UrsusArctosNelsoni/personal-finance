import { Auth0Client } from "@auth0/auth0-spa-js";
import { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

// db, validate and render are provided by the dashboard's classic script.
const cfg=LEDGER_CONFIG, el=id=>document.getElementById(id);
const status=el("sessionStatus"), callback=location.origin+location.pathname;
const auth=new Auth0Client({domain:cfg.domain,clientId:cfg.clientId,authorizationParams:{redirect_uri:callback,scope:"openid profile email"}});
const client=new ConvexClient(cfg.url);
const dataQuery=makeFunctionReference("household:listEssential"),apply=makeFunctionReference("household:saveEssential");
let pending=false,ready=false,latest=[],subscribed=false;
const ruleStore = "ledger-local-rules:" + cfg.url;
const sourceStore="ledger-local-sources:"+cfg.url;
const ids = new Map();
function remember(next,removed=[]){
  const sources=JSON.parse(localStorage.getItem(sourceStore)||"{}");
  for(const r of removed)delete sources[opaque(r.id)];
  for(const r of next.rows){
    const meta={};
    for(const k of ["statementId","statementName","statementMonth","importedAt","origin","raw"])
      if(r[k])meta[k]=r[k];
    if(Object.keys(meta).length)sources[opaque(r.id)]=meta;
  }
  localStorage.setItem(sourceStore,JSON.stringify(sources));
  localStorage.setItem(ruleStore,JSON.stringify(next.rules));
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function opaque(id){
  if(uuid.test(id))return id;
  if(!ids.has(id))ids.set(id,crypto.randomUUID());
  return ids.get(id);
}
function flatten(d, restore=false){
  const reviewed=new Map();
  const m=new Map(),put=(type,id,x)=>m.set(JSON.stringify([type,id]),JSON.stringify(x));
  for(const r of d.rows){
    const id=opaque(r.id);
    let vendor=r.vendor.trim();
    if(restore){
      let clean=window.knownMerchant(vendor)||reviewed.get(vendor);
      if(!clean){
        clean=window.prompt("Enter a short merchant name to share for this backup label (Cancel stops restore): "+vendor)?.trim();
        if(!clean)throw Error("Restore canceled before sending any records.");
        reviewed.set(vendor,clean);
      }
      vendor=clean;
    }
    if(!vendor || [vendor,r.account,r.category].some(x=>x.length>128))throw Error("Review merchant, account and category labels (maximum 128 characters).");
    const key=JSON.stringify(["row",id]);
    if(m.has(key))throw Error("Duplicate transaction ID in ledger.");
    put("row",id,{id,date:r.date,vendor,cents:r.cents,account:r.account,category:r.category,kind:r.kind});
  }
  for(const [k,v] of Object.entries(d.budgets))put("budget",k,v);
  for(const c of d.customCategories||[])put("category",c,true);
  return m;
}
function receive(){
  const next={rows:[],rules:JSON.parse(localStorage.getItem(ruleStore)||"{}"),budgets:Object.create(null),customCategories:[],theme:db.theme};
  const sources=JSON.parse(localStorage.getItem(sourceStore)||"{}");
  for(const {key,value} of latest){
    const [kind,id]=JSON.parse(key),v=JSON.parse(value);
    if(kind==="row")next.rows.push({...sources[id],...v});
    else if(kind==="category")next.customCategories.push(id);

    else if(kind==="budget")next.budgets[id]=v;
  }
  db=validate(next);render();
}
function gate(msg){
  ready=false;document.body.classList.remove("authorized");document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  status.textContent=msg;el("login").hidden=false;
}
window.householdSave=(previous,next,restore=false,removed=[])=>{
  if(!ready||pending)throw Error("Wait for household sync before saving again.");
  if(restore && latest.length)throw Error("Restore requires an empty household.");
  const old=flatten(previous),changes=[];
  for(const row of removed){
    const [entry]=flatten({...previous,rows:[row]}).entries();
    const [key,before]=entry;
    if(old.get(key)!==before)throw Error("Statement changed. Reopen it and try again.");
    changes.push({key,before,after:null});
  }
  for(const [key,after] of flatten(next,restore)){const before=old.get(key)??null;if(before!==after)changes.push({key,before,after})}
  if(!changes.length&&!restore){remember(next);receive();return Promise.resolve()}
  if(!navigator.onLine)throw Error("Reconnect to save household changes.");
  if(changes.length>2000)throw Error("Import fewer than 2,001 changed records at once.");
  pending=true;status.textContent="Saving household changes…";
  return client.mutation(apply,{changes,restore}).then(()=>{
    try{remember(next,removed)}catch{el("notice").textContent="Household saved. Browser storage could not save local rules or statement groups."}
    pending=false;receive();status.textContent="Household ledger · up to date";
  }).catch(err=>{
    pending=false;receive();status.textContent="Save failed. "+(err.data||"Review the latest records and try again.");el("notice").textContent=status.textContent;throw Error(status.textContent);
  });
};
el("login").onclick=()=>auth.loginWithRedirect();
el("logout").onclick=async()=>{gate("Signing out…");await client.close();await auth.logout({logoutParams:{returnTo:location.origin}})};
window.addEventListener("beforeunload",e=>{if(pending){e.preventDefault();e.returnValue=""}});
async function start(){
  if(location.search.includes("code=")&&location.search.includes("state=")){await auth.handleRedirectCallback();history.replaceState({},document.title,location.pathname)}
  await auth.checkSession();
  if(!await auth.isAuthenticated()){gate("Sign in to see your shared ledger.");return}
  el("logout").hidden=false;
  client.setAuth(async({forceRefreshToken})=>{
    await auth.getTokenSilently({cacheMode:forceRefreshToken?"off":"on"});
    return (await auth.getIdTokenClaims())?.__raw||null;
  },authenticated=>{
    if(!authenticated){gate("Sign in again to connect.");return}
    if(subscribed)return;subscribed=true;
    client.onUpdate(dataQuery,{},records=>{
      latest=records;if(pending)return;
      if(ready&&document.querySelector("dialog[open]")){document.querySelectorAll("dialog[open]").forEach(d=>d.close());el("notice").textContent="Household data changed on another device. Reopen the editor to use its latest values."}
      receive();ready=true;document.body.classList.add("authorized");el("login").hidden=true;status.textContent="Household ledger · up to date";
    },()=>gate("Access unavailable. Check that your Auth0 user ID is on the household allowlist."));
  });
}
start().catch(()=>gate("Sign-in unavailable. Check the configured callback URL and try again."));
