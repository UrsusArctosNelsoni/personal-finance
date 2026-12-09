import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";
const cfg={url:process.env.VITE_CONVEX_URL,domain:process.env.VITE_AUTH0_DOMAIN,clientId:process.env.VITE_AUTH0_CLIENT_ID};
let html=await readFile("index.html","utf8");
await rm("dist",{force:true,recursive:true});await mkdir("dist");
if(Object.values(cfg).some(Boolean)){
  if(!Object.values(cfg).every(Boolean))throw Error("Configure all three VITE_ variables or leave them all unset for local mode.");
  const origin=new URL(cfg.url).origin,auth=new URL("https://"+cfg.domain).origin;
  if(origin!==cfg.url||!origin.startsWith("https://")||auth!=="https://"+cfg.domain)throw Error("Use the HTTPS Convex origin and bare Auth0 hostname.");
  function replace(a,b){if(!html.includes(a))throw Error("Dashboard integration point missing");html=html.replace(a,b)}
  replace("script-src 'unsafe-inline' blob:","script-src 'self' 'unsafe-inline' blob:");
  replace("connect-src blob:","connect-src blob: "+origin+" "+origin.replace("https:","wss:")+" "+auth+"; frame-src "+auth);
  replace("<body>",'<body><section id="access" class="panel"><h1>Household ledger</h1><p id="sessionStatus" role="status">Connecting…</p><button id="login" hidden>Sign in</button><button id="logout" hidden>Sign out</button></section>');
  replace("</style>","body.authorized>#access{display:none}#profileDialog{width:min(360px,90vw)}#access{max-width:1240px;margin:12px auto}body:not(.authorized)>:is(header,main,dialog){display:none}#access h1{font-size:20px}#notice:not(:empty),#error:not(:empty),#sessionStatus{line-height:1.5;min-height:1.5em}</style>");
  replace('<button id="theme">Dark mode</button>', '<button id="theme">Dark mode</button><button type="button" id="profileButton" aria-haspopup="dialog">Profile</button>');
  replace('</body>', '<dialog id="profileDialog" aria-labelledby="profileTitle"><h2 id="profileTitle">Profile</h2><p id="profileStatus" role="status"></p><div class="actions"><button id="profileLogout">Sign out</button><form method="dialog"><button autofocus>Close</button></form></div></dialog><script>const profileDialog=document.getElementById("profileDialog"),profileStatus=document.getElementById("profileStatus"),sessionText=document.getElementById("sessionStatus");function syncProfileStatus(){profileStatus.textContent=sessionText.textContent}new MutationObserver(syncProfileStatus).observe(sessionText,{childList:true,characterData:true,subtree:true});document.getElementById("profileButton").onclick=()=>{syncProfileStatus();profileDialog.showModal()};document.getElementById("profileLogout").onclick=()=>document.getElementById("logout").click();</script></body>');
  replace("localStorage.getItem(key)","null");
  const disclosure="Shared with your household: date, reviewed merchant name, amount, account label, category, transaction type, and an opaque transaction ID. Custom categories and monthly budgets also sync. PDFs, bank descriptions, filenames and merchant rules stay on this device.";
  replace("function normalizeMerchant(desc){", "window.knownMerchant=value=>NORM_RULES.find(([pattern,name])=>name.toLowerCase()===value.toLowerCase()||pattern.test(value))?.[1]||'';function normalizeMerchant(desc){");
  replace("localStorage.setItem(key,JSON.stringify(next));db=next","const result=window.householdSave(db,next);db=next;result.catch(()=>{})");
  replace("Replace this browser’s ledger with ",disclosure+" Restore to an empty household only. You will be asked for a short name for each unrecognized merchant before anything is sent. Restore ");
  replace("localStorage.setItem(key,JSON.stringify(d));db=d","await window.householdSave(db,d,true)");
  replace("value=\"'+esc(r.vendor)+'\"><small","value=\"'+esc(window.knownMerchant(r.vendor)||(/^annual (?:membership )?fee$/i.test(String(r.raw||'').trim())?'Annual fee':'Unrecognized merchant'))+'\" placeholder=\"Enter merchant name\"><small");
  // Source identifiers and merchant aliases are device-local. Leave ambiguous matches for explicit review.
  replace("function review(name,miss,statementMonth){", "function review(name,miss,statementMonth){const candidateKey=r=>JSON.stringify([r.account.trim().toLowerCase(),r.date,r.cents,r.kind]);const existingCandidates=new Set(db.rows.map(candidateKey));");
  replace("dupe=counts.get(k)>0;if(dupe)", "dupe=counts.get(k)>0||existingCandidates.has(candidateKey(r));if(counts.get(k)>0)");
  replace("Possible duplicates start unchecked.", "Entries matching an existing account, date, amount and type start unchecked, even when merchant names differ. Include one only if it is a separate charge. Use the same account label on both devices.");
  replace("Review unknown merchants below.",disclosure+" Unknown merchants use the editable label Unrecognized merchant.");
  replace("$('commit').onclick=()=>","$('commit').onclick=async()=>");
  replace("$('error').textContent='Check the selected dates, merchants and amounts.';return", "const field=!validDateSafe(date.value)?date:!vendor.value.trim()?vendor:amt;tr.hidden=false;$('onlyOther').checked=false;updateReview();$('error').textContent='Row '+(Number(tr.dataset.i)+1)+' needs a valid '+field.getAttribute('aria-label').toLowerCase()+'.';field.focus();field.reportValidity();return");
  replace("save({...db,rules,rows});finish(", "try{await window.householdSave(db,{...db,rules,rows})}catch(err){$('error').textContent=err.message;return}finish(");
  replace("</body>",'<script src="./shared.js"></script></body>');
  await build({entryPoints:["shared.js"],outfile:"dist/shared.js",bundle:true,minify:true,platform:"browser",define:{LEDGER_CONFIG:JSON.stringify(cfg)}});
}
await writeFile("dist/index.html",html);
