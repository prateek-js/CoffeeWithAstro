const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Allow `require("../../assets/3d-viewer/webview.html")` in
// `ThreeDChartWebView.tsx` — Metro doesn't treat `.html` as an asset by
// default. See react-native-webview's documented local-HTML-file pattern.
config.resolver.assetExts.push("html");

module.exports = config;
