import { chromium } from "playwright";
import assert from "node:assert/strict";
// Run after npm run build with the matching NEXT_PUBLIC_SUPABASE_URL.
// Serve only static build files and synthetic data. No requests leave the browser.
const out = process.argv[2],
  origin = "http://localhost:33331";
const user = {
  id: crypto.randomUUID(),
  email: "demo@example.invalid",
  user_metadata: { display_name: "Sam Morgan" },
};
const stories = [
  "Sunday mornings in the kitchen",
  "My first car",
  "The summer we met",
].map((title, i) => ({
  title,
  id: crypto.randomUUID(),
  status: "ready",
  summary: "A family memory.",
  themes: [["Home", "Milestones", "Love"][i]],
  created_at: "2026-05-12",
  recordings: { duration_seconds: [162, 261, 213][i] },
}));
let creates = 0;
(async () => {
  const browser = await chromium.launch({
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await browser.newPage({ hasTouch: true });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => console.log("error", e.message.slice(0, 150)));
    const token = {
      access_token: "fake",
      refresh_token: "fake",
      user,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    await p
      .context()
      .addCookies([
        {
          url: origin,
          name:
            "sb-" +
            new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(
              ".",
            )[0] +
            "-auth-token",
          value:
            "base64-" +
            Buffer.from(JSON.stringify(token)).toString("base64url"),
        },
      ]);
    await p.route("**/*", (r) => {
      const url = new URL(r.request().url()),
        path = url.pathname;
      if (path === "/auth/v1/user") return r.fulfill({ json: user });
      if (path.includes("/rest/v1/"))
        return r.fulfill({
          json:
            {
              profiles: { display_name: "Sam Morgan" },
              stories,
              recordings: stories.map((s) => ({
                ...s,
                ...s.recordings,
                stories: s,
                status: "completed",
              })),
            }[path.split("/").pop()] || [],
        });
      if (path.includes("/storage/v1/object/"))
        return r.fulfill({ json: { Key: "test" } });
      if (path === "/api/recordings/create") {
        creates++;
        return r.fulfill({ json: { queued: true } });
      }
      if (url.origin !== origin) return r.abort();
      if (path.startsWith("/_next/static/"))
        return r.fulfill({ path: path.replace("/_next/", ".next/") });
      if (path.startsWith("/memories/"))
        return r.fulfill({ path: "public" + path });
      if (
        r.request().isNavigationRequest() &&
        ["/record", "/stories"].includes(path)
      )
        return r.fulfill({ path: ".next/server/app" + path + ".html" });
      return r.fulfill({ status: 404 });
    });
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    for (const [w, h, name] of [
      [1440, 960, "desktop"],
      [320, 650, "small"],
      [390, 844, "mobile"],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await p.goto(origin + "/record");
      await p.waitForSelector(".tp-letter");
      await p.waitForTimeout(400);
      if (out) await p.screenshot({ path: out + "/App-" + name + ".png" });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.getByLabel("Next question").click();
    await p.waitForSelector("text=smell like?");
    await click("Start recording");
    await p.waitForSelector("text=Pause");
    await p.waitForTimeout(1400);
    await click("Pause");
    await click("Resume");
    await click("Finish");
    await p.waitForSelector("text=Draft saved on this device");
    await p.reload();
    await click("Review recording");
    await p.waitForFunction(
      () => document.querySelector("audio")?.readyState > 0,
    );
    if (out) await p.screenshot({ path: out + "/App-review.png" });
    await p.context().setOffline(true);
    await click("Save letter");
    await p.waitForSelector("text=Offline.");
    assert.equal(creates, 0);
    await p.context().setOffline(false);
    await p.waitForURL("**/stories");
    assert.equal(creates, 1);
    await p.goto(origin + "/record");
    await click("Start recording");
    await p.waitForSelector("text=Pause");
    p.once("dialog", (dialog) => dialog.accept());
    await click("Discard recording");
    await p.reload();
    await p.locator(".tp-seal:enabled").waitFor();
    assert.match(await p.locator(".tp-seal").innerText(), /Start recording/);
    await p.goto(origin + "/stories#search");
    await p.waitForSelector(".tp-letter");
    await p.locator("input").first().fill("summer");
    await p.waitForTimeout(250);
    assert.equal(await p.locator(".tp-letter").count(), 1);
    console.log("Studio passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 400));
  process.exitCode = 1;
});
