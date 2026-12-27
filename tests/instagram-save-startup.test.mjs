import test from "node:test";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import ts from "typescript";

test("Instagram save function parses as an ES module before serving requests", () => {
  const source = readFileSync(new URL("../supabase/functions/save-instagram-listing/index.ts", import.meta.url), "utf8");
  // Preserve block-scoped declarations so duplicate bindings fail as they do on Supabase.
  const input = ts.transpile(source, { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext });
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], { input, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("verified link submission works without media and cannot clear video on repair", async () => {
  const source = readFileSync(new URL("../supabase/functions/save-instagram-listing/index.ts", import.meta.url), "utf8");
  const js = ts.transpile(source, { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS });
  let handler;
  const writes = [];
  const admin = {
    auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
    from: () => ({
      select() { return this; },
      eq() { return this; },
      maybeSingle: async () => ({ data: { is_active: true } }),
    }),
    rpc: async (name, args) => {
      writes.push(args.p_data);
      return { data: args.p_data.id };
    },
  };
  const permalink = "https://www.instagram.com/reel/abc/";
  const reel = { id: "123", permalink, media_type: "VIDEO", media_product_type: "REELS" };
  const run = new Function("exports", "require", "Deno", "fetch", js);
  run({}, () => ({ createClient: () => admin, notifyListing: async () => {} }),
    { serve: fn => { handler = fn; }, env: { get: () => "mock" } },
    async () => Response.json(reel));
  const submit = (extra = {}) => handler(new Request("https://example.test", {
    method: "POST", headers: { authorization: "Bearer mock" },
    body: JSON.stringify({
      id: "12345678-1234-4123-8123-123456789abc", instagram_media_id: "123",
      instagram_access_token: "mock", instagram_source_url: permalink,
      title: "Sample villa", description: "A sample property walkthrough.",
      city: "Bilaspur", locality: "Koni", contact_phone: "0000000000",
      purpose: "sale", property_type: "Villa", price_minor: 34000000, ...extra,
    }),
  }));
  assert.equal((await submit()).status, 201);
  for (const field of ["ownership_type", "possession_status", "property_age_years", "floor_number", "parking_spaces"]) {
    assert.equal(writes[0][field], null, field);
  }
  assert.equal(writes[0].video_path, null);
  assert.equal(writes[0].instagram_source_url, permalink);
  assert.equal((await submit({ media_only: true })).status, 422);
  assert.equal((await submit({ instagram_media_id: "456" })).status, 400);
  assert.equal(writes.length, 1);
});
