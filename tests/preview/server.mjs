// Local-only isolated UI harness. No environment or authentication is loaded.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import sharp from "sharp";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { tmpdir } from "node:os";
import path from "node:path";
import frame from "./frames.mjs";
(async () => {
  const files = new Map();
  const css = await postcss([tailwind()]).process(
    fs.readFileSync("app/globals.css", "utf8"),
    { from: path.resolve("app/globals.css") },
  );
  files.set("/style.css", [
    "text/css",
    css.css + fs.readFileSync("app/studio.css", "utf8"),
  ]);
  const client = path.resolve("tests/preview/client.jsx");
  const out = await build({
    entryPoints: [client],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "offline",
        setup(b) {
          b.onResolve({ filter: /supabase\/client/ }, () => ({ path: client }));
          b.onResolve({ filter: /next\/link/ }, () => ({
            path: "link",
            namespace: "fake",
          }));
          b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
            contents: 'export default "span"',
          }));
        },
      },
    ],
  });
  files.set("/preview.js", [
    "application/javascript",
    out.outputFiles[0].contents,
  ]);
  files.set("/", [
    "text/html",
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>To Posterity · Film preview</title><link rel="stylesheet" href="/style.css"><body><div id="root"></div><script src="/preview.js"></script></body></html>`,
  ]);
  const directory = fs.mkdtempSync(path.join(tmpdir(), "tp-frames-"));
  try {
    for (let i = 0; i < 3; i++)
      for (const tone of ["day", "night"]) {
        const data = await sharp(Buffer.from(frame(i, tone === "night")))
          .jpeg()
          .toBuffer();
        files.set("/" + tone + i + ".jpg", ["image/jpeg", data]);
        fs.writeFileSync(path.join(directory, tone + i + ".jpg"), data);
      }
    for (let i = 0; i < 8; i++) {
      const code = i.toString(2).padStart(3, "0");
      const frames = [...code]
        .map(
          (c, n) =>
            "file " + (c === "1" ? "night" : "day") + n + ".jpg\nduration 3",
        )
        .join("\n");
      fs.writeFileSync(
        path.join(directory, "frames.txt"),
        frames + "\nfile " + (code[2] === "1" ? "night" : "day") + "2.jpg\n",
      );
      const file = "film-" + code + ".mp4";
      execFileSync(
        "ffmpeg",
        [
          "-nostdin",
          "-loglevel",
          "error",
          "-f",
          "concat",
          "-safe",
          "1",
          "-i",
          "frames.txt",
          "-vf",
          "fps=12",
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-pix_fmt",
          "yuv420p",
          "-t",
          "9",
          "-movflags",
          "+faststart",
          file,
        ],
        { cwd: directory },
      );
      files.set("/" + file, [
        "video/mp4",
        fs.readFileSync(path.join(directory, file)),
      ]);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  http
    .createServer((req, res) => {
      const item = files.get(req.url.split("?")[0]);
      if (!item) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader("Content-Type", item[0]);
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; connect-src 'none'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      );
      res.end(item[1]);
    })
    .listen(Number(process.env.PREVIEW_PORT || 3010), "127.0.0.1", () => {
      console.log("Offline review ready");
      process.send?.("ready");
    });
})();
