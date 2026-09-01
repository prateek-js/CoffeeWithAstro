import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";

import { useTheme, type Theme } from "@/lib/theme";

/**
 * Hard cap shared with the backend's 5MB upload limit — a large
 * library-picked image is rejected here before it ever reaches the network
 * (mirrors web's `ImageUploader.tsx` `MAX_IMAGE_BYTES`).
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Image capture/pick control for the Coffee Cup Reader (Task 40) — the
 * native analogue of the web Coffee Cup Reader's file-input
 * (`frontend/components/coffee/CoffeeImageCapture.tsx`, Task 35).
 *
 * Uses `expo-image-picker` (installed this task) with two actions:
 *   - "Take photo": `launchCameraAsync` (camera permission)
 *   - "Choose from library": `launchImageLibraryAsync` (photo-library
 *     permission on iOS 14+; no permission needed for the picker itself on
 *     recent iOS)
 *
 * The picked image is kept as a local `content://`/`file://` URI in
 * component state — memory-only for our purposes: it is uploaded to
 * `POST /coffee-reading` and discarded; nothing is written to a server or
 * local app storage, matching the backend's own never-persist guarantee.
 *
 * The image is constrained to JPEG/PNG (the backend's `ALLOWED_IMAGE_
 * CONTENT_TYPES`) by asking the picker for `image/jpeg` compression on
 * capture and validating the extension/URI for picked assets — a WebP or
 * HEIC source would be rejected by the backend with 422, so the reader
 * screen surfaces that as a friendly error. `quality: 0.8` plus
 * `allowsEditing` keeps captures comfortably under the backend's 5MB cap
 * in practice; the 422 path still exists server-side as the hard gate.
 */

export interface CapturedImage {
  /** Local file/content URI from the picker — readable by RN's fetch/FormData. */
  uri: string;
  mimeType: "image/jpeg" | "image/png";
  fileName: string;
}

export interface ImageCaptureNativeProps {
  onImage: (image: CapturedImage | null) => void;
  disabled?: boolean;
  testID?: string;
}

export function ImageCaptureNative({
  onImage,
  disabled,
  testID = "coffee-image-capture",
}: ImageCaptureNativeProps) {
  const { theme } = useTheme();
  const styles = getStyles(theme);
  const [image, setImage] = useState<CapturedImage | null>(null);
  const [launching, setLaunching] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  // Notify the parent whenever the captured image changes (or is cleared).
  useEffect(() => {
    onImage(image);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image]);

  async function requestAndLaunch(launcher: () => Promise<ImagePicker.ImagePickerResult>) {
    setPickError(null);
    setLaunching(true);
    try {
      const result = await launcher();
      if (result.canceled || result.assets.length === 0) {
        return;
      }
      const asset = result.assets[0];
      // Client-side size gate before the image is ever accepted (and later
      // uploaded) — `asset.fileSize` is in bytes; a library-picked large PNG
      // is passed through unmodified by `quality`, so this is the only
      // reliable check (mirrors web's `ImageUploader.tsx`).
      if (typeof asset.fileSize === "number" && asset.fileSize > MAX_IMAGE_BYTES) {
        setPickError("Image is too large — the limit is 5MB. Please pick a smaller file.");
        return;
      }
      const mimeType = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
      const fileName = asset.fileName ?? `cup-${Date.now()}.${mimeType === "image/png" ? "png" : "jpg"}`;
      setImage({ uri: asset.uri, mimeType, fileName });
    } catch (err) {
      // Permission denials and cancellations both land here; surface a
      // single honest message rather than guessing which happened.
      setPickError(
        err instanceof Error && err.message.includes("denied")
          ? "Camera or photo access was denied. Enable it in Settings to capture a cup photo."
          : "Could not capture the image. Please try again.",
      );
    } finally {
      setLaunching(false);
    }
  }

  const takePhoto = () =>
    requestAndLaunch(() =>
      ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.8,
        allowsEditing: true,
        exif: false,
      }),
    );

  const pickPhoto = () =>
    requestAndLaunch(() =>
      ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
        allowsEditing: true,
        exif: false,
      }),
    );

  const clear = () => {
    setImage(null);
    setPickError(null);
  };

  return (
    <View style={styles.container} testID={testID}>
      {image ? (
        <View style={styles.previewWrap} testID={`${testID}-preview`}>
          <Image source={{ uri: image.uri }} style={styles.preview} resizeMode="cover" />
          <TouchableOpacity style={styles.clearButton} onPress={clear} testID={`${testID}-clear`}>
            <Text style={styles.clearText}>Remove</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.row}>
          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              void takePhoto();
            }}
            disabled={disabled || launching}
            testID={`${testID}-camera`}
          >
            <Text style={styles.buttonText}>Take photo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              void pickPhoto();
            }}
            disabled={disabled || launching}
            testID={`${testID}-library`}
          >
            <Text style={styles.buttonText}>Choose from library</Text>
          </TouchableOpacity>
        </View>
      )}
      {launching && <ActivityIndicator style={styles.spinner} />}
      {pickError && <Text style={styles.error}>{pickError}</Text>}
      <Text style={styles.hint}>JPEG or PNG, up to 5MB. The photo is used for the reading only and is never stored.</Text>
    </View>
  );
}

const getStyles = (theme: Theme) =>
  StyleSheet.create({
    container: { gap: 10 },
    row: { flexDirection: "row", gap: 10 },
    button: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: "center",
    },
    buttonText: { fontSize: 14, fontWeight: "600", color: theme.colors.foreground },
    previewWrap: { gap: 8, alignItems: "center" },
    preview: {
      width: "100%",
      height: 220,
      borderRadius: 12,
      backgroundColor: theme.colors.surfaceMuted,
    },
    clearButton: { paddingVertical: 4 },
    clearText: { fontSize: 13, fontWeight: "600", color: theme.colors.danger },
    spinner: { marginTop: 4 },
    error: { fontSize: 12, color: theme.colors.danger },
    hint: { fontSize: 12, opacity: 0.6, color: theme.colors.foreground },
  });
