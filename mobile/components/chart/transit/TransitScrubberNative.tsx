import { useMemo, useState } from "react";
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { useTheme } from "@/lib/theme";

interface TransitScrubberNativeProps {
  /** 0-100 */
  value: number;
  onChange: (pct: number) => void;
  /** Percentage moved by a screen-reader increment/decrement. */
  step?: number;
  label?: string;
  testID?: string;
}

const THUMB = 22;

/**
 * Dependency-free horizontal slider: a touch/drag track built on PanResponder
 * (no `@react-native-community/slider`), exposed to assistive tech as an
 * adjustable control.
 */
export function TransitScrubberNative({
  value,
  onChange,
  step = 2,
  label = "Timeline",
  testID = "transit-scrubber",
}: TransitScrubberNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(0);

  const responder = useMemo(() => {
    const emit = (x: number) => {
      if (width <= 0) return;
      onChange(Math.max(0, Math.min(100, (x / width) * 100)));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => emit(event.nativeEvent.locationX),
      onPanResponderMove: (event) => emit(event.nativeEvent.locationX),
    });
  }, [width, onChange]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  const clamped = Math.max(0, Math.min(100, value));
  const thumbLeft = (clamped / 100) * Math.max(0, width - THUMB);

  return (
    <View
      style={styles.hit}
      onLayout={handleLayout}
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "increment") onChange(Math.min(100, clamped + step));
        if (event.nativeEvent.actionName === "decrement") onChange(Math.max(0, clamped - step));
      }}
      {...responder.panHandlers}
    >
      <View style={[styles.track, { backgroundColor: c.border }]} pointerEvents="none">
        <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: c.primary }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.thumb, { left: thumbLeft, backgroundColor: c.primary, borderColor: c.background }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 36, justifyContent: "center" },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6 },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 2, top: 7 },
});
