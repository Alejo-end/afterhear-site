import { createHash } from "node:crypto";
import fs from "node:fs";
import { defineConfig, type Plugin } from "vite";

// BASE is the path the site is served from: "/" locally, "/afterhear-site/" on GitHub Pages (set by
// tools/deploy.sh).
const hash = (f: string) => createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 10);

// The wordmark lives in one file, src/brand/wordmark.svg. This puts it into the page once as the
// symbol "wm"; every <use href="#wm"> shows it. The fonts of the first screen get a preload.
function brand(): Plugin {
  return {
    name: "afterhear-brand",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const svg = fs.readFileSync("src/brand/wordmark.svg", "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
        const vb = /viewBox="([^"]+)"/.exec(svg)![1];
        const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
        const [, , w, h] = vb.split(/\s+/).map(Number);
        html = html
          .replace("<!--wordmark-->", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="wm" viewBox="${vb}">${inner}</symbol></svg>`)
          .replace("</head>", `  <style>:root{--wm-ratio:${(w / h).toFixed(4)}}</style>\n  </head>`);
        const fonts = Object.keys(ctx.bundle ?? {}).filter((f) => /\.woff2$/.test(f));
        const links = fonts.map((f) => `<link rel="preload" href="${process.env.BASE ?? "/"}${f}" as="font" type="font/woff2" crossorigin>`).join("\n    ");
        return html.replace("<!--preload-->", links);
      },
    },
  };
}

export default defineConfig({
  base: process.env.BASE ?? "/",
  define: {
    __GLB_VERSION__: JSON.stringify(hash("public/model/afterhear.glb")),
    __GLB_1K_VERSION__: JSON.stringify(hash("public/model/afterhear-1k.glb")),
  },
  plugins: [brand()],
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }, // three.js is most of it
});
