import { createCelestialScene } from "./scene.js";

/**
 * WebView entry point (TASK-031a). Bridges `postMessage` traffic between
 * this offline scene and the React Native host (`ThreeDChartWebView.tsx`,
 * TASK-031b) — this file is the source of truth for that message schema:
 *
 * Inbound (host -> WebView, `webViewRef.current.postMessage(JSON.stringify(msg))`):
 *   { type: "chart-data", chart: ChartData, showHouseRays?: boolean, showOrbits?: boolean }
 *   { type: "set-options", showHouseRays?: boolean, showOrbits?: boolean }
 *   { type: "theme", background?: string }   // hex color, e.g. "#0b0f19"
 *   { type: "select-planet", name: string | null }
 *
 * Outbound (WebView -> host, `window.ReactNativeWebView.postMessage(JSON.stringify(msg))`):
 *   { type: "ready" }                          // sent once after first render, so the
 *                                               // host knows it's safe to post chart-data
 *   { type: "planet-selected", name: string }  // tap-to-inspect
 *   { type: "planet-hovered", name: string | null }
 */

function postToHost(message) {
  const payload = JSON.stringify(message);
  if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === "function") {
    window.ReactNativeWebView.postMessage(payload);
  } else if (window.parent && window.parent !== window) {
    // Plain-browser / iframe smoke-testing fallback (no RN bridge present).
    window.parent.postMessage(payload, "*");
  }
}

function init() {
  const canvas = document.getElementById("scene-canvas");

  const scene = createCelestialScene({
    canvas,
    onSelectPlanet: (name) => postToHost({ type: "planet-selected", name }),
    onHoverPlanet: (name) => postToHost({ type: "planet-hovered", name }),
  });

  function resizeToWindow() {
    scene.resize(window.innerWidth, window.innerHeight);
  }
  resizeToWindow();
  window.addEventListener("resize", resizeToWindow);

  canvas.addEventListener("pointermove", (e) => scene.handlePointerMove(e.clientX, e.clientY));
  canvas.addEventListener("click", (e) => scene.handleClick(e.clientX, e.clientY));

  function handleIncoming(raw) {
    let message;
    try {
      message = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    if (!message || typeof message !== "object") return;

    switch (message.type) {
      case "chart-data":
        scene.setChartData(message.chart, {
          showHouseRays: message.showHouseRays,
          showOrbits: message.showOrbits,
        });
        break;
      case "set-options":
        scene.setOptions({ showHouseRays: message.showHouseRays, showOrbits: message.showOrbits });
        break;
      case "theme":
        scene.setBackground(message.background);
        break;
      case "select-planet":
        scene.setSelectedPlanet(message.name);
        break;
      default:
        break;
    }
  }

  // react-native-webview delivers messages via `window.onmessage` on iOS and
  // `document.onmessage` on Android — listen on both for parity.
  window.addEventListener("message", (event) => handleIncoming(event.data));
  document.addEventListener("message", (event) => handleIncoming(event.data));

  postToHost({ type: "ready" });

  window.__celestialScene = scene;
}

if (document.readyState === "complete" || document.readyState === "interactive") {
  init();
} else {
  document.addEventListener("DOMContentLoaded", init);
}
