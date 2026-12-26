import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";

test("Discover renders real media, link-only covers and contact preferences", async () => {
  const server = await createServer({
    configFile: false,
    server: {middlewareMode:true, ws:false, hmr:false, watch:null},
    optimizeDeps: {noDiscovery:true},
    esbuild: {jsx:"automatic"},
    define: {"process.env.NEXT_PUBLIC_SUPABASE_URL": '""', "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": '""'},
  });
  try {
    const {default: Feed} = await server.ssrLoadModule("/app/components/DiscoverReels.tsx");
    const item = {
      id:"test", title:"2BHK VILLA", property_type:"Villa", city:"Bilaspur", locality:"Koni",
      price_minor:340000000, purpose:"sale", bedrooms:2, contact_phone:"9000000000",
      contact_preference:"whatsapp", instagram_source_url:"https://www.instagram.com/reel/example/",
    };
    const render = (overrides) => renderToStaticMarkup(createElement(Feed, {items:[{...item,...overrides}]}));
    const grid = render({video_url:"/tour.mp4",poster_url:"/cover.jpg"});
    assert.match(grid, /<video[^>]+tour\.mp4/);
    assert.doesNotMatch(grid, /<dialog|walk-switch|autoplay|loop=/i);
    assert.match(grid, /Play walkthrough/);
    assert.match(grid, /poster="\/cover.jpg"/);
    assert.match(grid, /₹34 Lakh/);
    assert.match(grid, /2 BHK Villa/);
    assert.match(grid, /wa.me\/919000000000/);
    assert.doesNotMatch(grid, /href="tel:/);
    const link = render({contact_preference:"call"});
    assert.match(link, /Instagram Reel/);
    assert.match(link, /href="tel:\+919000000000"/);
    assert.doesNotMatch(link, /<iframe|<video|contact-sheet|wa\.me/);
    assert.doesNotMatch(render({contact_phone:null}), /wa\.me|href="tel:/);
  } finally {
    await server.close();
  }
});
