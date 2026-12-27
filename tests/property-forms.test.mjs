import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let server, Marketplace, PostForm;
before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
    plugins: [{
      name: "render-portal-forms",
      enforce: "pre",
      transform(code, id) {
        // Render just the forms without starting the portal's auth and data effects.
        if (id.endsWith("/app/Portal.tsx")) return code + "\nexport { Marketplace, PostForm }";
      },
    }],
  });
  ({ Marketplace, PostForm } = await server.ssrLoadModule("/app/Portal.tsx"));
});
after(async () => server?.close());

const render = (component, props) => renderToStaticMarkup(createElement(component, props));

test("home and Discover start with the same city choices and wait for a city to enable locality", () => {
  const home = render(Marketplace, { activeFeedTab: "home" });
  const discover = render(Marketplace, { activeFeedTab: "explore" });
  const cities = html => html.match(/<select name="city">.*?<\/select>/)?.[0];
  assert.match(home, /<form class="home-hero-search">.*?name="city".*?name="locality".*?id="home-search-input"/);
  assert.match(cities(home), /All cities.*Raipur.*Bilaspur.*Bangalore/);
  assert.equal(cities(discover), cities(home));
  for (const html of [home, discover]) {
    assert.match(html, /<select name="locality" disabled="">.*?Select city first/);
  }
});

test("new listings default to Upload and start blank for every media source", () => {
  const upload = render(PostForm, {});
  assert.match(upload, /aria-pressed="true">Upload<\/button>.*?>Instagram<\/button>.*?>Reel link<\/button>/);
  assert.doesNotMatch(upload, /name="instagram_url"/);
  const link = render(PostForm, { startWithLink: true });
  assert.match(link, /aria-pressed="true">Reel link<\/button>.*?name="instagram_url"/);
  const imported = render(PostForm, { instagramReel: { id: "123", caption: "A caption is not a listing title" } });
  for (const form of [upload, link, imported]) {
    assert.doesNotMatch(form, /<input(?![^>]+type="checkbox")[^>]+value="[^"]+"/);
    assert.doesNotMatch(form, /<option[^>]*value="[^"]+"[^>]* selected|<textarea[^>]*>[^<]+/);
    assert.match(form, /<option value="" selected="">Select city/);
    assert.match(form, /<select disabled="" required=""><option value="" selected="">Select city first/);
  }
});

test("an existing listing keeps its source and saved fields, including zero values", () => {
  const form = render(PostForm, { initial: {
    id: "sample", title: "Garden villa", city: "Bilaspur", locality: "Koni", purpose: "sale",
    property_type: "Villa", price_minor: 12000000, parking_spaces: 0, contact_phone: "0000000000",
    instagram_source_url: "https://www.instagram.com/reel/sample/",
  } });
  assert.match(form, /name="instagram_url"[^>]*value="https:\/\/www.instagram.com\/reel\/sample\/"/);
  assert.match(form, /name="title"[^>]*value="Garden villa"/);
  assert.match(form, /selected="">Bilaspur.*selected="">Koni/);
  assert.match(form, /name="parking"[^>]*value="0"/);
  assert.match(form, /name="phone"[^>]*value="0000000000"/);
});
