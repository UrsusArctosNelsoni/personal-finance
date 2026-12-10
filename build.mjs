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
  function installChartLabels(){
  const tip=document.createElement('div');
  tip.id='chartTooltip';
  tip.hidden=true;
  tip.style.cssText='position:fixed;z-index:1000;pointer-events:none;max-width:85vw;background:color-mix(in srgb,var(--card) 78%,transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--ink);border:1px solid color-mix(in srgb,var(--tone) 55%,transparent);border-radius:12px;padding:8px 12px;font:inherit;font-size:13px;line-height:1.45;box-shadow:0 4px 16px #0002';
  document.body.append(tip);
  const heading=document.createElement('strong'),details=document.createElement('div'),swatch=document.createElement('i');
  swatch.style.cssText='display:inline-block;width:9px;height:9px;margin-right:7px;background:var(--tone);border-radius:50%';
  const name=document.createTextNode('');heading.append(swatch,name);tip.append(heading,details);
  details.style.cssText='font-variant-numeric:tabular-nums;margin-left:16px';
  function prepare(svg){
    for(const title of svg.querySelectorAll('title')){
      const mark=title.parentElement;
      mark.dataset.hoverLabel=title.textContent;mark.setAttribute('aria-label',title.textContent);title.remove();
    }
  }
  const panels=document.querySelectorAll('#refLine,#refStack,#refCats,#trend');
  const observer=new MutationObserver(changes=>{for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===1)prepare(node)});
  for(const panel of panels){prepare(panel);observer.observe(panel,{childList:true,subtree:true})}
  let tone;
  function labelAt(e){
    tone='var(--accent)';
    const target=e.target;
    const slice=target.closest('[data-slices]');
    if(slice){
      const box=slice.getBoundingClientRect(),x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;
      const radius=Math.hypot(x,y);
      if(radius<.31||radius>.5)return;
      const slices=JSON.parse(slice.dataset.slices),total=slices.reduce((a,p)=>a+p[1],0);
      let value=((Math.atan2(x,-y)/(2*Math.PI)+1)%1)*total;
      for(const [name,n] of slices){value-=n;if(value<0){tone=chartColor(name);return name+' · '+money(n)+' · '+(100*n/total).toFixed(1)+'%'}}
    }
    const marked=target.closest('[data-chart-label]');
    if(marked)return marked.dataset.chartLabel;
    const rank=target.closest('.rank .track,.rank,.shares>div');
    if(rank)return [...(rank.closest('.rank')||rank).querySelectorAll('.row>*, :scope>span')].map(el=>el.textContent).join(' · ');
    const svg=target.closest('svg');
    if(!svg)return;
    const mark=target.closest('[data-hover-label]');
    if(mark){tone=mark.getAttribute('fill')||mark.querySelector('rect')?.getAttribute('fill')||tone;return mark.dataset.hoverLabel}
    const matrix=svg.getScreenCTM();if(!matrix)return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    if(svg.closest('#pace')){
      const slider=document.getElementById('dayPoint');
      if(point.x<86||point.x>666||point.y<24||point.y>185)return;
      slider.value=Math.max(1,Math.round((point.x-86)/580*slider.max));slider.oninput();
      return document.getElementById('dayRead').textContent;
    }
    let closest,distance=Infinity;
    for(const dot of svg.querySelectorAll('circle')){const d=Math.hypot(dot.cx.baseVal.value-point.x,dot.cy.baseVal.value-point.y);if(d<distance){closest=dot;distance=d}}
    if(distance<45){tone=closest.getAttribute('fill')||tone;return closest.dataset.hoverLabel}
  }
  document.addEventListener('pointermove',e=>{
    const label=labelAt(e);tip.hidden=!label;if(!label)return;
    const [first,...rest]=label.split(' · ');name.data=first;details.textContent=rest.join(' · ');tip.style.setProperty('--tone',tone);
    tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,e.clientX+12))+'px';
    tip.style.top=(e.clientY+tip.offsetHeight+18>innerHeight?Math.max(4,e.clientY-tip.offsetHeight-8):e.clientY+12)+'px';
  });
  document.addEventListener('pointerleave',()=>tip.hidden=true);
  document.addEventListener('scroll',()=>tip.hidden=true,true);
}
  replace("x=i=>times.length===1?355:95+520*i/(times.length-1)", "spacing=Math.min(132,540/times.length),x=i=>355+(i-(times.length-1)/2)*spacing");
  replace("const width=Math.min(62,370/times.length)", "const width=Math.min(88,spacing*0.7)");
  replace("min=area&&vals.length>1?Math.max(0,Math.floor(Math.min(...vals)*0.95/100)*100):0", "min=0");
  replace("class=\"ring\" role", "class=\"ring\" data-slices=\"'+esc(JSON.stringify(shares))+'\" role");
  replace("class=\"pie\" role", "class=\"pie\" data-slices=\"'+esc(JSON.stringify(pairs))+'\" role");
  replace("return '<div style=\"'+(d===1?", "return '<div data-chart-label=\"'+label(month)+' · Day '+d+' · '+money(v)+'\" style=\"'+(d===1?");
  replace("bars=(v,max,min,color)=>", "bars=(v,max,min,color,description)=>");
  replace("<div class=\"meter\"><i", "<div class=\"meter\" data-chart-label=\"'+esc(description)+' · '+money(v)+'\"><i");
  replace("bars(x.a,max,min,'var(--accent)')", "bars(x.a,max,min,'var(--accent)',x.n+' · '+label(month))");
  replace("bars(x.b,max,min,'var(--past)')", "bars(x.b,max,min,'var(--past)',x.n+' · '+label(prior))");
  replace("</body>", "<script>("+installChartLabels.toString()+")()</script></body>");
  replace("field.after(menu);picker={field,menu};", "const host=field.closest('dialog')||document.body;\n host.append(menu);menu.style.cssText='position:fixed;inset:auto;margin:0;min-width:0;max-width:none;box-sizing:border-box;z-index:1500;display:flex;flex-direction:column';\n list.style.minHeight='0';\n if(menu.showPopover){menu.setAttribute('popover','manual');menu.showPopover()}\n if(innerHeight-field.getBoundingClientRect().bottom<145)field.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});\n const reposition=()=>{\n   if(!field.isConnected||host.tagName==='DIALOG'&&!host.open){closePicker();return}\n   const r=field.getBoundingClientRect(),width=Math.min(innerWidth-16,Math.max(r.width,210));\n   menu.style.width=width+'px';menu.style.left=Math.max(8,Math.min(r.left,innerWidth-width-8))+'px';\n   menu.style.top=(r.bottom+4)+'px';menu.style.maxHeight=Math.max(0,innerHeight-r.bottom-12)+'px';\n };\n const onScroll=e=>{if(!menu.contains(e.target))reposition()};\n const observer=new MutationObserver(()=>{if(!field.isConnected||host.tagName==='DIALOG'&&!host.open)closePicker()});\n observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});\n document.addEventListener('scroll',onScroll,true);window.addEventListener('resize',reposition);\n picker={field,menu,cleanup(){observer.disconnect();document.removeEventListener('scroll',onScroll,true);window.removeEventListener('resize',reposition)}};reposition();");
  replace("const {field,menu}=picker;picker=null;", "const {field,menu,cleanup}=picker;picker=null;cleanup();");
  replace("if(menu.getBoundingClientRect().bottom>innerHeight)menu.scrollIntoView({block:'nearest',inline:'nearest'});", "");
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
  replace("function reviewSaved(){", "function localMerchant(r){return r.vendor==='Unrecognized merchant'?(r.raw||r.vendor):r.vendor}\nfunction merchantCell(r){const name=localMerchant(r);return esc(name)+(r.raw&&r.raw!==name?'<small style=\"display:block;white-space:normal\">'+esc(r.raw)+'</small>':'')}\nfunction reviewSaved(){");
  replace("esc(r.vendor)+'</td><td>'+esc(r.account)", "merchantCell(r)+'</td><td>'+esc(r.account)");
  replace("esc(r.vendor)+'</td><td>'+rows.length", "merchantCell(r)+'</td><td>'+rows.length");
  replace("esc(r.vendor)+'</td><td>'+money(r.cents)", "merchantCell(r)+'</td><td>'+money(r.cents)");
  replace("const k=cleanDescriptor(r.vendor)||r.vendor.toLowerCase();", "const k=r.vendor==='Unrecognized merchant'&&!r.raw?r.id:cleanDescriptor(localMerchant(r))||r.id;");
  replace("(r.vendor+' '+r.category)", "(r.vendor+' '+(r.raw||'')+' '+r.category)");
  replace("cleanDescriptor(tr.querySelector('[aria-label=Merchant]').value)", "cleanDescriptor(tr.querySelector('[aria-label=Merchant]').value==='Unrecognized merchant'?pending[tr.dataset.i].raw:tr.querySelector('[aria-label=Merchant]').value)");
  replace("cleanDescriptor(other.querySelector('[aria-label=Merchant]').value)", "cleanDescriptor(other.querySelector('[aria-label=Merchant]').value==='Unrecognized merchant'?pending[other.dataset.i].raw:other.querySelector('[aria-label=Merchant]').value)");
  replace("const recover=pending.map", "const savedByKey=new Map(),countsByKey=new Map();\n for(const r of db.rows){const k=candidateKey(r);savedByKey.set(k,savedByKey.has(k)?null:r)}\n for(const r of pending){const k=candidateKey(r);countsByKey.set(k,(countsByKey.get(k)||0)+1)}\n const detailById=new Map();\n const recover=pending.map");
  replace("const k=signature(r),matches=existing.get(k);return incoming", "const coarse=candidateKey(r),target=savedByKey.get(coarse);if(target&&!target.raw&&target.origin!=='manual'&&countsByKey.get(coarse)===1&&r.raw&&(target.vendor==='Unrecognized merchant'||target.vendor===r.vendor)){detailById.set(target.id,r.raw);return target.id}const k=signature(r),matches=existing.get(k);return incoming");
  replace("Link existing matching entries to this statement without adding copies", "Recover local details for matching saved entries without adding copies");
  replace("link.has(r.id)?{...r,...meta}:r", "link.has(r.id)?{...r,...meta,raw:detailById.get(r.id)||r.raw}:r");
  replace("auto(r.vendor,r.raw||r.vendor)", "auto(localMerchant(r),r.raw||r.vendor)");
  replace("rules[r.vendor.toLowerCase()]=el.value", "rules[localMerchant(r).toLowerCase()]=el.value");
  replace("[r.vendor.toLowerCase()]:cat,[cleanDescriptor(r.vendor)]:cat", "[localMerchant(r).toLowerCase()]:cat,[cleanDescriptor(localMerchant(r))]:cat");
  replace("rules[r.vendor.toLowerCase()]=cat;rules[cleanDescriptor(r.vendor)]=cat", "rules[localMerchant(r).toLowerCase()]=cat;rules[cleanDescriptor(localMerchant(r))]=cat");
  replace("rules[cleanDescriptor(vendor.value)]=cat.value;rules[vendor.value.trim().toLowerCase()]=cat.value", "const merchant=vendor.value==='Unrecognized merchant'?pending[tr.dataset.i].raw:vendor.value;rules[cleanDescriptor(merchant)]=cat.value;rules[merchant.trim().toLowerCase()]=cat.value");
  replace("$('import').onclick=()=>{dialog('Import a statement',", "$('import').onclick=()=>beginImport();function beginImport(replacing=null){dialog(replacing?'Replace statement':'Import a statement',");
  replace("$('imp').onsubmit=async e=>", "if(replacing){$('src').value=replacing[0].account;$('src').readOnly=true;$('closing').value=replacing[0].statementMonth||replacing.map(r=>r.date.slice(0,7)).sort().at(-1)}$('imp').onsubmit=async e=>");
  replace("review(f.name,missed,/\\.pdf$/i.test(f.name)?$('closing').value:null)", "review(f.name,missed,/\\.pdf$/i.test(f.name)?$('closing').value:null,replacing)");
  replace("function review(name,miss,statementMonth){", "function review(name,miss,statementMonth,replacing=null){const removed=new Set((replacing||[]).map(r=>r.id));const kept=db.rows.filter(r=>!removed.has(r.id));");
  replace("new Set(db.rows.map(candidateKey))", "new Set(kept.map(candidateKey))");
  replace("for(const r of db.rows){const k=signature(r)", "for(const r of kept){const k=signature(r)");
  replace("for(const r of db.rows){const k=candidateKey(r)", "for(const r of kept){const k=candidateKey(r)");
  replace("for(let r of db.rows){let k=signature(r)", "for(let r of kept){let k=signature(r)");
  replace("const rows=db.rows.map(r=>link.has", "const rows=db.rows.filter(r=>!removed.has(r.id)).map(r=>link.has");
  replace("await window.householdSave(db,{...db,rules,rows})", "if(replacing && !confirm('Replace '+replacing.length+' saved entries with '+add.length+' selected entries?'))return;await window.householdSave(db,{...db,rules,rows},false,replacing||[])");
  replace("id=\"commit\">Save selected entries</button>", "id=\"commit\">'+(replacing?'Replace statement':'Save selected entries')+'</button>");
  replace("$('backStatements').onclick=openStatements;", "$('backStatements').onclick=openStatements;\n  if(rows[0].statementId){\n    const actions=document.createElement('div');actions.className='actions';$('backStatements').after(actions);\n    for(const action of ['Replace','Delete']){\n      const button=document.createElement('button');button.textContent=action+' statement';actions.append(button);\n      button.onclick=async()=>{\n        const current=db.rows.filter(r=>r.statementId===rows[0].statementId);\n        if(!current.length){openStatements();return}\n        if(action==='Replace'){beginImport(current);return}\n        if(!confirm('Delete '+title(current)+' and its '+current.length+' entries from the shared ledger?'))return;\n        try{await window.householdSave(db,{...db,rows:db.rows.filter(r=>r.statementId!==rows[0].statementId)},false,current);openStatements();$('notice').textContent='Statement deleted.'}\n        catch(err){$('editStatus').textContent=err.message}\n      };\n    }\n  }else{$('editStatus').textContent='To delete or replace a whole statement, open it in the browser where it was imported.'}");
  replace("<th>Merchant</th><th>Entries</th><th>Suggested category</th>", "<th>Merchant</th><th>Account</th><th>Type</th><th>Entries</th><th>Suggested category</th>");
  replace("function reviewSaved(){", "function reviewColumn(rows,key){return [...new Set(rows.map(row=>row[key]))].sort().map(esc).join(', ')}\nfunction reviewSaved(){");
  replace("merchantCell(r)+'</td><td>'+rows.length", "merchantCell(r)+'</td><td>'+reviewColumn(rows,'account')+'</td><td>'+reviewColumn(rows,'kind')+'</td><td>'+rows.length");
  replace("<input id=\"search\" type=\"search\" placeholder=\"Search merchant or category\" aria-label=\"Search transactions\"></div><div class=\"scroll\" id=\"ledger\"></div>", "</div><div class=\"scroll\" id=\"ledger\"><table><thead><tr><th>Date</th><th>Merchant</th><th>Account</th><th>Category</th><th>Type</th><th class=\"num\">Amount</th></tr><tr id=\"txFilters\"><td><input type=\"date\" id=\"txDay\" aria-label=\"Filter by day\"></td><td><input id=\"search\" type=\"search\" placeholder=\"Name or description\" aria-label=\"Filter by merchant\"></td><td><select id=\"txAccount\" aria-label=\"Filter by account\"></select></td><td><select id=\"txCategory\" aria-label=\"Filter by category\"></select></td><td><select id=\"txType\" aria-label=\"Filter by type\"></select></td><td><span class=\"txRange\"><input type=\"number\" step=\".01\" id=\"txMin\" placeholder=\"Min\" aria-label=\"Minimum amount\"><input type=\"number\" step=\".01\" id=\"txMax\" placeholder=\"Max\" aria-label=\"Maximum amount\"></span></td></tr></thead><tbody id=\"txRows\"></tbody></table></div>");
  replace("</style>", "#txFilters td{vertical-align:top}#txFilters input,#txFilters select{box-sizing:border-box;width:100%;min-width:6em}#txFilters .txRange{display:flex;gap:4px}#txFilters .txRange input{min-width:4em;width:5em}</style>");
  replace("function render(){", "function filterTransactions(rows){\n  for(const [id,key] of [['txAccount','account'],['txCategory','category'],['txType','kind']]){\n    const select=$(id),value=select.value;\n    const names=[...new Set(rows.map(row=>row[key]))].sort();\n    if(key==='category'&&!names.includes('Other'))names.unshift('Other');\n    select.innerHTML='<option value=\"\">All</option>'+opts(names,value);\n    if(key==='category'){const other=Array.from(select.options).find(o=>o.value==='Other');other.value='Other';other.textContent='Uncategorized (Other)';}\n    select.value=names.includes(value)?value:'';\n  }\n  const day=$('txDay').value, query=$('search').value.trim().toLowerCase();\n  const min=$('txMin').valueAsNumber,max=$('txMax').valueAsNumber;\n  return rows.filter(r=>{\n    const cents=r.kind==='Refund'?-r.cents:r.cents;\n    return (!day||r.date===day)&&(!query||(r.vendor+' '+(r.raw||'')).toLowerCase().includes(query))&&\n      (!$('txAccount').value||r.account===$('txAccount').value)&&(!$('txCategory').value||r.category===$('txCategory').value)&&\n      (!$('txType').value||r.kind===$('txType').value)&&(isNaN(min)||cents>=Math.round(min*100))&&(isNaN(max)||cents<=Math.round(max*100));\n  });\n}\n$('txFilters').oninput=e=>{if(e.target.id!=='search')render()};\nfunction render(){");
  replace("$('ledger').innerHTML=shown.length?'<table><tr><th>Date</th><th>Merchant</th><th>Account</th><th>Category</th><th>Type</th><th class=\"num\">Amount</th></tr>'+shown.map", "$('txRows').innerHTML=shown.length?shown.map");
  replace("</td></tr>').join('')+'</table>':'<p class=\"muted\">'+(db.rows.length?'No matching entries.':'Import a statement or add your first manual payment.')+'</p>'", "</td></tr>').join(''):'<tr><td colspan=\"6\" class=\"muted\">'+(db.rows.length?'No matching entries.':'Import a statement or add your first manual payment.')+'</td></tr>'");
  replace("let q=$('search').value.toLowerCase(), shown=rows.filter(r=>(r.vendor+' '+(r.raw||'')+' '+r.category).toLowerCase().includes(q))", "let shown=filterTransactions(rows)");
  const reviewStart=html.indexOf("function reviewSaved(){"),reviewEnd=html.indexOf("$('reviewSaved').onclick=reviewSaved;",reviewStart);
  if(reviewStart<0||reviewEnd<0)throw Error("Review dialog missing");
  html=html.slice(0,reviewStart)+"function reviewSaved(){\n const entries=db.rows.filter(r=>r.category==='Other'&&r.kind!=='Transfer').sort((a,b)=>b.date.localeCompare(a.date));\n const options=['Leave for later',...categories().filter(c=>c!=='Other')];\n const rows=entries.map((r,i)=>{\n  const suggested=auto(localMerchant(r),r.raw||r.vendor);\n  return '<tr><td>'+esc(r.date)+'</td><td>'+merchantCell(r)+'</td><td>'+esc(r.account)+'</td><td>'+esc(r.kind)+'</td><td class=\"num\">'+money(r.kind==='Refund'?-r.cents:r.cents)+'</td><td><select aria-label=\"Category for '+esc(localMerchant(r))+'\" data-group=\"'+i+'\">'+categoryOptions(options,suggested==='Other'?'Leave for later':suggested)+'</select></td></tr>';\n });\n dialog('Review uncategorized spending',rows.length?'<p>Choose a category for each transaction. Select Leave for later to keep an entry uncategorized.</p><div class=\"scroll\"><table><tr><th>Date</th><th>Merchant</th><th>Account</th><th>Type</th><th class=\"num\">Amount</th><th>Suggested category</th></tr>'+rows.join('')+'</table></div><p><button class=\"primary\" id=\"applyGroups\">Save categories</button></p><p id=\"reviewError\" role=\"alert\"></p>':'<p>All saved spending has a category.</p>');\n if(!rows.length)return;\n $('applyGroups').onclick=async()=>{\n  const chosen=new Map(),learned=new Map(),rules={...db.rules};\n  for(const el of $('body').querySelectorAll('[data-group]')){\n   if(el.value==='Leave for later')continue;\n   const r=entries[Number(el.dataset.group)],merchant=localMerchant(r);\n   chosen.set(r.id,el.value);\n   if(merchant==='Unrecognized merchant')continue;\n   for(const key of [merchant.toLowerCase(),cleanDescriptor(merchant)]){\n    if(key)learned.set(key,learned.has(key)&&learned.get(key)!==el.value?null:el.value);\n   }\n  }\n  for(const [key,category] of learned)if(category)rules[key]=category;\n  try{await window.householdSave(db,{...db,rules,rows:db.rows.map(r=>chosen.has(r.id)?{...r,category:chosen.get(r.id)}:r)})}\n  catch(error){$('reviewError').textContent=error.message;return}\n  $('modal').close();render();$('notice').textContent=chosen.size+' entries categorized.';\n };\n}\n"+html.slice(reviewEnd);
  replace("</body>",'<script src="./shared.js"></script></body>');
  await build({entryPoints:["shared.js"],outfile:"dist/shared.js",bundle:true,minify:true,platform:"browser",define:{LEDGER_CONFIG:JSON.stringify(cfg)}});
}
await writeFile("dist/index.html",html);
