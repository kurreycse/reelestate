import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("finalizer submits a validated owner draft once and rejects status conflicts", async () => {
  const source = readFileSync("supabase/functions/finalize-property-listing/index.ts", "utf8");
  const js = ts.transpile(source, {target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.CommonJS});
  const id = "12345678-1234-4123-8123-123456789abc";
  const row = {id, owner_id:"owner", status:"draft", row_version:1};
  let handler, notifications = 0;
  const admin = {
    auth: {getUser: async () => ({data:{user:{id:"owner"}}})},
    from(table) {
      let changes;
      const filters = {};
      return {
        select(){return this;},
        eq(key,value){filters[key]=value;return this;},
        update(data){changes=data;return this;},
        async maybeSingle(){
          if(table === "profiles") return {data:{is_active:true}};
          if (changes) {
            assert.deepEqual(filters,{id,owner_id:"owner",status:"draft",row_version:1});
            Object.assign(row, changes);
          }
          return {data:row};
        }
      };
    },
  };
  new Function("exports","require","Deno",js)({},()=>({
    createClient:()=>admin, notifyListing:async()=>{notifications++;}
  }),{serve:fn=>{handler=fn;},env:{get:()=>"mock"}});
  const submit = () => handler(new Request("https://example.test",{
    method:"POST",headers:{authorization:"Bearer mock"},
    body:JSON.stringify({id,status:"pending_review",title:"Edited home",purpose:"sale",
      description:"An edited listing for a property.",city:"Raipur",locality:"Mowa",
      contact_phone:"0000000000",property_type:"Villa",contact_preference:"both",
      posted_by:"owner",price_minor:100000,instagram_source_url:"https://www.instagram.com/reel/abc123/",
      owner_id:"other",moderator_id:"other"})
  }));
  assert.equal((await submit()).status,200);
  assert.equal(row.title,"Edited home");
  assert.equal(row.status,"pending_review");
  assert.equal(row.owner_id,"owner");
  assert.equal(row.moderator_id,undefined);
  assert.equal((await submit()).status,409);
  row.status="published";
  assert.equal((await submit()).status,409);
  row.status="draft";
  row.owner_id="other";
  assert.equal((await submit()).status,409);
  assert.equal(notifications,1);
});
