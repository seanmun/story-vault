import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
const server = fork(new URL("./server.mjs", import.meta.url), [], {
  env: { ...process.env, PREVIEW_PORT: "33729" },
});
let b;
try {
  await Promise.race([
    once(server, "message"),
    once(server, "exit").then(() => {
      throw Error("Fixture server stopped");
    }),
  ]);
  b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  p.on("dialog", (d) => d.accept());
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  await p.goto("http://127.0.0.1:33729/");
  await p.getByRole("button", { name: "Choose photo" }).nth(1).click();
  const sample = await p.request.get("http://127.0.0.1:33729/day0.jpg");
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.jpg",
      mimeType: "image/jpeg",
      buffer: await sample.body(),
    });
  await p.getByLabel("Age or time period", { exact: false }).fill("About 25");
  await button("Use for this story").click();
  await p.getByText("Chosen for this story · About 25").waitFor();
  await p.getByRole("button", { name: "Choose photo" }).nth(1).click();
  await button("Use default instead").click();
  await p
    .getByText("Chosen for this story · About 25")
    .waitFor({ state: "hidden" });
  await button("Plan my scenes").click();
  await button("Draw missing pictures").click();
  await button("Looks good").click();
  await p.getByText("1 of 3 approved").waitFor();
  await button("Change picture").click();
  await p.locator("textarea").fill("Evening, please");
  await button("Draw this moment").click();
  await p.getByText("0 of 3 approved").waitFor();
  assert(await button("Make my film with these pictures").isDisabled());
  for (let i = 0; i < 3; i++) {
    await button("Looks good").click();
    await p.getByText(i + 1 + " of 3 approved").waitFor();
  }
  assert(
    await p.evaluate(() => innerWidth >= document.documentElement.scrollWidth),
  );
  if (process.env.SHOT)
    await p.screenshot({ path: process.env.SHOT, fullPage: true });
  await button("Make my film with these pictures").click();
  await p.locator("video").waitFor();
  assert((await p.locator("video").getAttribute("src")).includes("100.mp4"));
  await p.locator("video").evaluate((v) => v.play());
  await p.waitForFunction(
    () => document.querySelector("video").currentTime > 0,
  );
  await p.reload();
  await button("Make it for me").click();
  await p.locator("video").waitFor();
  console.log(
    "Plan, illustration, approval reset, assembly, playback and automatic path passed",
  );
} finally {
  server.kill();
  await b?.close();
}
