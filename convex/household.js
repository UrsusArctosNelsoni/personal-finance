import { queryGeneric as query, mutationGeneric as mutation } from "convex/server";
import { v, ConvexError } from "convex/values";

async function authorize(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  const members = (process.env.HOUSEHOLD_USER_IDS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!identity || !members.includes(identity.subject)) throw new ConvexError("Household access required.");
}
const rowFields = new Set("id date vendor account category kind cents raw origin statementId statementName statementMonth importedAt issuerCategory".split(" "));
function check(key, value) {
  const [type, id] = JSON.parse(key);
  if (typeof id !== "string" || !id || id.length > 1000 || JSON.stringify([type,id]) !== key) throw new Error("Invalid record key");
  const obj = JSON.parse(value);
  if (type === "row" && obj && obj.id === id && Number.isSafeInteger(obj.cents) && obj.cents >= 0 &&
      ["Charge","Refund","Transfer"].includes(obj.kind) && /^\d{4}-\d{2}-\d{2}$/.test(obj.date) &&
      ["vendor","account","category"].every(k => typeof obj[k] === "string") &&
      Object.entries(obj).every(([k,x]) => rowFields.has(k) && (k === "cents" || x === null || typeof x === "string" && x.length <= 5000))) return;
  if (type === "rule" && typeof obj === "string" && obj.length <= 128) return;
  if (type === "category" && obj === true && id.length <= 64) return;
  if (type === "budget" && /^\d{4}-\d{2}$/.test(id) && Number.isSafeInteger(obj) && obj >= 0) return;
  throw new ConvexError("Unsupported ledger record.");
}
export const list = query({
  args: {}, handler: async ctx => { await authorize(ctx); return (await ctx.db.query("entries").collect()).map(({key,value})=>({key,value})); }
});
export const apply = mutation({
  args: { changes: v.array(v.object({ key:v.string(), before:v.union(v.null(),v.string()), after:v.string() })) },
  handler: async (ctx,{changes}) => {
    await authorize(ctx);
    if(changes.length > 2000) throw new ConvexError("Import at most 2,000 changed records at once.");
    for(const {key,before,after} of changes){
      check(key,after);
      const record=await ctx.db.query("entries").withIndex("by_key",q=>q.eq("key",key)).unique();
      if(record?.value===after)continue;
      if((record?.value??null)!==before)throw new ConvexError("Another device edited this item. Review the latest values and retry.");
      if(record)await ctx.db.patch(record._id,{value:after});else await ctx.db.insert("entries",{key,value:after});
    }
  }
});
