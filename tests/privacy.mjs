import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {saveEssential as apply,listEssential as list} from '../convex/household.js';
const base={rows:[],customCategories:[],rules:{},budgets:{}};
const next={...base,rules:{PRIVATE_RULE:'Food'},rows:[{id:'PRIVATE_DERIVED',date:'2026-07-01',vendor:'Shop',account:'Card',category:'Food',kind:'Charge',cents:123,raw:'PRIVATE_RAW',statementName:'PRIVATE_FILE'}]};
let resolve,reject,wire;
const storage=new Map();
const ctx={LEDGER_CONFIG:{url:'synthetic'},location:{origin:'local',pathname:'/'},Auth0Client:class{},ConvexClient:class{mutation(_,args){wire=args;return new Promise((ok,no)=>{resolve=ok;reject=no})}},makeFunctionReference:x=>x,document:{getElementById:()=>({})},crypto:{randomUUID},window:{addEventListener(){},knownMerchant:()=>null,prompt:()=>'Shop'},navigator:{onLine:true},db:base,validate:x=>x,render(){},localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)}};
let source=readFileSync(new URL('../shared.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').split('start().catch')[0];
vm.runInNewContext(source+'\nready=true;',ctx);
const save=ctx.window.householdSave;
let complete=false;
const saved=save(base,next,true).then(()=>complete=true);
assert(!complete);assert(wire.restore);assert(!JSON.stringify(wire).includes('PRIVATE'));
const change=wire.changes[0],row=JSON.parse(change.after);
assert.deepEqual(Object.keys(row).sort(),['id','date','vendor','cents','account','category','kind'].sort());
resolve();await saved;assert(complete);assert([...storage.values()].join().includes('PRIVATE_RULE'));
const failed=save(base,next);reject(Error('synthetic'));await assert.rejects(failed,/Save failed/);
assert.throws(()=>save(base,{...next,rows:[...next.rows,...next.rows]}),/Duplicate/);
assert.throws(()=>save(base,{...next,rows:Array.from({length:2001},()=>({...row,id:randomUUID()}))}),/2,001/);
process.env.HOUSEHOLD_USER_IDS='synthetic-member';
let inserted;
const db={query:()=>({first:async()=>inserted,collect:async()=>inserted?[inserted]:[],withIndex:()=>({unique:async()=>inserted})}),insert:async(_,rec)=>{inserted=rec}};
const context=subject=>({db,auth:{getUserIdentity:async()=>subject?{subject}:null}});
for(const subject of [null,'outsider']){
 await assert.rejects(list._handler(context(subject),{}),/access/);
 await assert.rejects(apply._handler(context(subject),{changes:[change]}),/access/);
}
const member=context('synthetic-member');
await apply._handler(member,{changes:[change],restore:true});
assert.equal((await list._handler(member,{})).length,1);
await assert.rejects(apply._handler(member,{changes:[],restore:true}),/empty household/);
for(const bad of [{...change,after:JSON.stringify({...row,raw:'PRIVATE'})},{...change,before:JSON.stringify({...row,statementName:'PRIVATE'})},{key:'["rule","PRIVATE"]',after:'"category"',before:null}]){
 await assert.rejects(apply._handler(member,{changes:[bad]}),/Unsupported/);
}
console.log('Synthetic payload, acknowledgement, rejection, restore, size and authorization checks passed.');
