import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { useTheme } from "@/lib/theme";
import type { ChartPlanet, HouseCusps } from "@/types/chart";

// Metro resolves this via the `assetExts` entry added in `metro.config.js`.
// `webview.html` is a self-contained bundle (Three.js + scene code inlined)
// produced by `npm run build:3d-viewer` — see
// `scripts/build-3d-viewer-webview-html.js`.
const ThreeDViewerHtml = require("../../assets/3d-viewer/webview.html");

export interface ThreeDChartWebViewProps {
  planets: ChartPlanet[];
  houseCusps?: HouseCusps | null;
  showHouseRays?: boolean;
  showOrbits?: boolean;
  onSelectPlanet?: (planet: ChartPlanet) => void;
}

type OutboundMessage =
  | { type: "ready" }
  | { type: "planet-selected"; name: string }
  | { type: "planet-hovered"; name: string | null };

export function ThreeDChartWebView({
  planets,
  houseCusps,
  showHouseRays = true,
  showOrbits = true,
  onSelectPlanet,
}: ThreeDChartWebViewProps) {
  const { theme } = useTheme();
  const webViewRef = useRef<WebView>(null);
  const readyRef = useRef(false);

  const postToWebView = (message: object) => {
    webViewRef.current?.postMessage(JSON.stringify(message));
  };

  const sendChartData = () => {
    postToWebView({
      type: "chart-data",
      chart: { planets, house_cusps: houseCusps ?? undefined },
      showHouseRays,
      showOrbits,
    });
  };

  const sendTheme = () => {
    postToWebView({ type: "theme", background: theme.colors.background });
  };

  useEffect(() => {
    if (!readyRef.current) return;
    sendChartData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planets, houseCusps, showHouseRays, showOrbits]);

  useEffect(() => {
    if (!readyRef.current) return;
    sendTheme();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.colors.background]);

  const handleMessage = (event: WebViewMessageEvent) => {
    let message: OutboundMessage;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (!message || typeof message !== "object") return;

    if (message.type === "ready") {
      readyRef.current = true;
      sendChartData();
      sendTheme();
      return;
    }

    if (message.type === "planet-selected") {
      const planet = planets.find((p) => p.name === message.name);
      if (planet && onSelectPlanet) onSelectPlanet(planet);
    }
  };

  return (
    <View style={styles.container} testID="three-d-chart-webview">
      <WebView
        ref={webViewRef}
        source={ThreeDViewerHtml}
        originWhitelist={["file://*", "about:blank"]}
        onShouldStartLoadWithRequest={(request) =>
          // Navigation-lock (2026-10 review fix, defense-in-depth): the
          // viewer is a bundled, self-contained asset — the only legitimate
          // loads are its own file:// document and the about:blank the
          // Android WebView starts on. Any http(s) request (e.g. an
          // injected anchor or a redirect) is refused rather than followed.
          request.url.startsWith("file://") || request.url === "about:blank"
        }
        onMessage={handleMessage}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess
        setSupportMultipleWindows={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
  webview: { flex: 1, backgroundColor: "transparent" },
});
