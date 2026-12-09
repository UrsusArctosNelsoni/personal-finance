import { Auth0Client } from "@auth0/auth0-spa-js";
import { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

// db, validate and render are provided by the dashboard's classic script.
const cfg=LEDGER_CONFIG, el=id=>document.getElementById(id);
const status=el("sessionStatus"), callback=location.origin+location.pathname;
const auth=new Auth0Client({domain:cfg.domain,clientId:cfg.clientId,authorizationParams:{redirect_uri:callback,scope:"openid profile email"}});
const client=new ConvexClient(cfg.url);
const dataQuery=makeFunctionReference("household:list"),apply=makeFunctionReference("household:apply");
let pending=false,ready=false,latest=[],subscribed=false;
function flatten(d){
  const m=new Map(),put=(type,id,x)=>m.set(JSON.stringify([type,id]),JSON.stringify(x));
  for(const r of d.rows)put("row",r.id,r);
  for(const [k,v] of Object.entries(d.rules))put("rule",k,v);
  for(const [k,v] of Object.entries(d.budgets))put("budget",k,v);
  for(const c of d.customCategories||[])put("category",c,true);
  return m;
}
function receive(){
  const next={rows:[],rules:Object.create(null),budgets:Object.create(null),customCategories:[],theme:db.theme};
  for(const {key,value} of latest){
    const [kind,id]=JSON.parse(key),v=JSON.parse(value);
    if(kind==="row")next.rows.push(v);
    else if(kind==="category")next.customCategories.push(id);
    else if(kind==="rule")next.rules[id]=v;
    else if(kind==="budget")next.budgets[id]=v;
  }
  db=validate(next);render();
}
function gate(msg){
  ready=false;document.body.classList.remove("authorized");document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  status.textContent=msg;el("login").hidden=false;
}
window.householdSave=(previous,next)=>{
  if(!ready||pending)throw Error("Wait for household sync before saving again.");
  const old=flatten(previous),changes=[];
  for(const [key,after] of flatten(next)){const before=old.get(key)??null;if(before!==after)changes.push({key,before,after})}
  if(!changes.length)return;
  if(!navigator.onLine)throw Error("Reconnect to save household changes.");
  if(changes.length>2000)throw Error("Import fewer than 2,001 changed records at once.");
  pending=true;status.textContent="Saving household changes…";
  client.mutation(apply,{changes}).then(()=>{
    pending=false;receive();status.textContent="Household ledger · up to date";
  }).catch(err=>{
    pending=false;receive();status.textContent="Save failed. "+(err.data||"Review the latest records and try again.");el("notice").textContent=status.textContent;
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
