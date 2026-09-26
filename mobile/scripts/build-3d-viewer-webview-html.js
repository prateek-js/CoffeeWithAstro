// Produces `assets/3d-viewer/webview.html` — a self-contained variant of
// `assets/3d-viewer/index.html` with `bundle.js` inlined directly into a
// `<script>` tag instead of referenced via `<script src="bundle.js">`.
//
// `ThreeDChartWebView.tsx` loads this file via `require(...)`, and Metro's
// asset pipeline does not guarantee two separately-`require()`'d sibling
// files (an HTML shell + its external bundle) end up co-located at runtime —
// inlining removes that dependency entirely. `index.html` + `bundle.js`
// stay as a separate pair, used only for local browser/Playwright dev
// testing (opened directly, not through Metro).
//
// Run via `npm run build:3d-viewer` (chained after the esbuild step).
const fs = require("fs");
const path = require("path");

const viewerDir = path.join(__dirname, "..", "assets", "3d-viewer");
const bundlePath = path.join(viewerDir, "bundle.js");
const outputPath = path.join(viewerDir, "webview.html");

const bundleSource = fs.readFileSync(bundlePath, "utf8");

const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <title>Celestial Astrolabe</title>
    <style>
      html,
      body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0b0f19;
        overflow: hidden;
      }
      #scene-canvas {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
      }
    </style>
  </head>
  <body>
    <canvas id="scene-canvas"></canvas>
    <script>
${bundleSource}
    </script>
  </body>
</html>
`;

fs.writeFileSync(outputPath, html);
console.log(`Wrote ${path.relative(process.cwd(), outputPath)} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);
