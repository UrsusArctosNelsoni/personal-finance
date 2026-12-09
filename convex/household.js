import { queryGeneric as query, mutationGeneric as mutation } from "convex/server";
import { v, ConvexError } from "convex/values";

async function authorize(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  const members = (process.env.HOUSEHOLD_USER_IDS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!identity || !members.includes(identity.subject)) throw new ConvexError("Household access required.");
}
const rowFields = new Set("id date vendor account category kind cents".split(" "));
function check(key, value) {
  const [type, id] = JSON.parse(key);
  if (typeof id !== "string" || !id || id.length > 1000 || JSON.stringify([type,id]) !== key) throw new Error("Invalid record key");
  const obj = JSON.parse(value);
  if (type === "row" && obj && obj.id === id && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) && Number.isSafeInteger(obj.cents) && obj.cents >= 0 &&
      ["Charge","Refund","Transfer"].includes(obj.kind) && /^\d{4}-\d{2}-\d{2}$/.test(obj.date) &&
      ["vendor","account","category"].every(k => typeof obj[k] === "string" && obj[k].trim() && obj[k].length <= 128) &&
      Object.entries(obj).every(([k,x]) => rowFields.has(k) && (k === "cents" || x === null || typeof x === "string" && x.length <= 5000))) return;

  if (type === "category" && obj === true && id.length <= 64) return;
  if (type === "budget" && /^\d{4}-\d{2}$/.test(id) && Number.isSafeInteger(obj) && obj >= 0) return;
  throw new ConvexError("Unsupported ledger record.");
}
export const listEssential = query({
  args: {}, handler: async ctx => { await authorize(ctx); return (await ctx.db.query("entries").collect()).map(({key,value})=>{ check(key,value); return {key,value}; }); }
});
export const saveEssential = mutation({
  args: { restore: v.optional(v.boolean()), changes: v.array(v.object({ key:v.string(), before:v.union(v.null(),v.string()), after:v.union(v.null(),v.string()) })) },
  handler: async (ctx,{changes,restore}) => {
    await authorize(ctx);
    if(restore && await ctx.db.query("entries").first()) throw new ConvexError("Restore requires an empty household.");
    if(changes.length > 2000) throw new ConvexError("Import at most 2,000 changed records at once.");
    for(const {key,before,after} of changes){
      if(after!==null)check(key,after);
      else if(before===null||JSON.parse(key)[0]!=="row")throw new ConvexError("Invalid transaction removal.");
      if(before !== null) check(key,before);
      const record=await ctx.db.query("entries").withIndex("by_key",q=>q.eq("key",key)).unique();
      if(record?.value===after)continue;
      if((record?.value??null)!==before)throw new ConvexError("Another device edited this item. Review the latest values and retry.");
      if(after===null){await ctx.db.delete(record._id);continue}
      if(record)await ctx.db.patch(record._id,{value:after});else await ctx.db.insert("entries",{key,value:after});
    }
  }
});
