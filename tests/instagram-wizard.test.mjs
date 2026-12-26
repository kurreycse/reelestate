import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";
import { Children } from "react";

test("Instagram wizard gates selection, draft writes, validation and final submission", async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
  });
  try {
    const { default: Wizard } = await server.ssrLoadModule("/app/components/InstagramReelImporter.tsx");
    const events = [];
    function buttons(step, count = 2, busy = false) {
      const view = Wizard({
        step, count, busy, connected: true, role: "owner",
        onConnect: () => events.push("connect"),
        onSwitch: () => events.push("switch"),
        onStep: next => events.push(next),
        onSave: target => events.push(target),
      });
      const panel = Children.toArray(view.props.children).at(-1);
      const footer = Children.toArray(panel.props.children).at(-1);
      return Children.toArray(footer.props.children).filter(child => child.type === "button");
    }
    assert.equal(buttons("Select", 0).at(-1).props.disabled, true);
    assert.ok(buttons("Review", 2, true).every(button => button.props.disabled));
    for (const step of ["Connect", "Select", "Details", "Review"]) {
      const primary = buttons(step).at(step === "Connect" ? 0 : -1);
      assert.equal(primary.props.disabled, false);
      primary.props.onClick();
    }
    assert.deepEqual(events, ["connect", "draft", "validate", "pending_review"]);
    buttons("Connect")[1].props.onClick();
    assert.equal(events.at(-1), "switch");
    buttons("Review")[0].props.onClick();
    assert.equal(events.at(-1), "Details");
  } finally {
    await server.close();
  }
});
