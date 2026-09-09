import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "@/lib/theme";

/**
 * Brew Ritual (ui-design.md Module 1, TASK-002) — native twin of
 * `frontend/components/daily-brew/BrewRitualCard.tsx`: a guided pour-over
 * timer with steps, a daily mantra, and a one-shot celebratory
 * confetti/steam flourish driven by React Native's core Animated API (the
 * project deliberately has no reanimated dependency). Mirrors the web
 * celebration: particles fall and fade over ~2.6s, steam wisps rise over
 * ~3.2s, and the whole overlay auto-clears after 5s.
 */

const BREW_STEPS: { label: string; seconds: number; note: string }[] = [
  { label: "Bloom", seconds: 45, note: "Pour twice the coffee's weight in water. Let the grounds de-gas." },
  { label: "First pour", seconds: 45, note: "Pour in slow spirals up to 60% of your target water." },
  { label: "Second pour", seconds: 45, note: "Top up to full weight with one steady center pour." },
  { label: "Drawdown", seconds: 45, note: "Let the bed settle. Swirl the cup gently." },
];

const TOTAL_SECONDS = BREW_STEPS.reduce((sum, step) => sum + step.seconds, 0);

const PARTICLE_COUNT = 8;

const DAILY_MANTRAS = [
  "Today's cup: patience steeps faster than worry.",
  "One steady pour at a time — the cosmos handles the rest.",
  "Warm cup, warm mind. Begin.",
  "The stars ground the beans; you grind the day.",
];

function currentStepIndex(elapsed: number): number {
  let acc = 0;
  for (let i = 0; i < BREW_STEPS.length; i++) {
    acc += BREW_STEPS[i].seconds;
    if (elapsed < acc) return i;
  }
  return BREW_STEPS.length - 1;
}

interface CelebrationFxProps {
  visible: boolean;
}

/** Confetti + steam overlay. Each particle is its own Animated.Value so the
 * fall/rotate curves can differ per particle, like the web CSS keyframes. */
function CelebrationFx({ visible }: CelebrationFxProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const particles = useRef(
    Array.from({ length: PARTICLE_COUNT }, () => new Animated.Value(0)),
  ).current;

  const steam = useRef(
    Array.from({ length: 2 }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    if (!visible) {
      particles.forEach((v) => v.setValue(0));
      steam.forEach((v) => v.setValue(0));
      return;
    }

    const animations: Animated.CompositeAnimation[] = [];

    particles.forEach((v, i) => {
      v.setValue(0);
      animations.push(
        Animated.timing(v, {
          toValue: 1,
          duration: 2600,
          delay: i * 180,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      );
    });

    steam.forEach((v, i) => {
      v.setValue(0);
      animations.push(
        Animated.timing(v, {
          toValue: 1,
          duration: 3200,
          delay: i * 1100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      );
    });

    Animated.parallel(animations).start();

    return () => animations.forEach((a) => a.stop());
  }, [visible, particles, steam]);

  const styles = useMemo(() => getStyles(c), [c]);

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={styles.fxLayer} aria-hidden>
      {particles.map((v, i) => {
        const translateY = v.interpolate({
          inputRange: [0, 1],
          outputRange: [-12, 240],
        });
        const rotate = v.interpolate({
          inputRange: [0, 1],
          outputRange: ["0deg", "540deg"],
        });
        const opacity = v.interpolate({
          inputRange: [0, 0.12, 0.85, 1],
          outputRange: [0, 0.9, 0.9, 0],
        });
        const color = i % 3 === 0 ? c.success : i % 2 === 0 ? c.primary : c.accent;
        const round = i % 2 === 0;
        return (
          <Animated.View
            key={`particle-${i}`}
            style={[
              styles.particle,
              round && styles.particleRound,
              i % 3 === 2 && styles.particleTall,
              { left: `${8 + i * 11}%`, backgroundColor: color, opacity, transform: [{ translateY }, { rotate }] },
            ]}
          />
        );
      })}

      {steam.map((v, i) => {
        const translateY = v.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -110],
        });
        const scaleX = v.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.8],
        });
        const opacity = v.interpolate({
          inputRange: [0, 0.25, 1],
          outputRange: [0, 0.5, 0],
        });
        return (
          <Animated.View
            key={`steam-${i}`}
            style={[
              styles.steam,
              i === 1 && styles.steamOffset,
              { opacity, transform: [{ translateY }, { scaleX }] },
            ]}
          />
        );
      })}
    </View>
  );
}

export function BrewRitualCardNative() {
  const { theme } = useTheme();
  const c = theme.colors;

  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const celebrationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mantra = DAILY_MANTRAS[new Date().getDate() % DAILY_MANTRAS.length];

  const complete = elapsed >= TOTAL_SECONDS;
  const stepIndex = complete ? BREW_STEPS.length - 1 : currentStepIndex(elapsed);
  const step = BREW_STEPS[stepIndex];
  const stepElapsed = complete
    ? step.seconds
    : Math.min(elapsed - BREW_STEPS.slice(0, stepIndex).reduce((s, st) => s + st.seconds, 0), step.seconds);
  const stepProgress = stepElapsed / step.seconds;
  const totalProgress = Math.min(elapsed / TOTAL_SECONDS, 1);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= TOTAL_SECONDS) {
          clearInterval(interval);
          return TOTAL_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (running && elapsed >= TOTAL_SECONDS) {
      setRunning(false);
      setCelebrating(true);
      celebrationTimeoutRef.current = setTimeout(() => setCelebrating(false), 5000);
    }
  }, [running, elapsed]);

  useEffect(
    () => () => {
      if (celebrationTimeoutRef.current) clearTimeout(celebrationTimeoutRef.current);
    },
    [],
  );

  const start = useCallback(() => {
    if (complete) setElapsed(0);
    setCelebrating(false);
    setRunning(true);
  }, [complete]);

  const reset = useCallback(() => {
    setRunning(false);
    setCelebrating(false);
    setElapsed(0);
  }, []);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  const styles = useMemo(() => getStyles(c), [c]);

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
      testID="brew-ritual-card"
    >
      <Text style={[styles.tag, { color: c.foreground }]}>BREW RITUAL</Text>
      <Text style={[styles.title, { color: c.foreground }]}>Today's Pour</Text>

      <View style={styles.timerBlock}>
        <Text style={[styles.timer, { color: c.foreground }]} testID="brew-timer">
          {minutes}:{String(seconds).padStart(2, "0")}
        </Text>
        <Text style={[styles.status, { color: c.foreground }]}>
          {complete
            ? "Your brew is ready. Enjoy. ☕"
            : running
              ? `Step ${stepIndex + 1}: ${step.label}`
              : "Ready to begin"}
        </Text>
      </View>

      <View style={[styles.barBg, { backgroundColor: c.surfaceMuted }]}>
        <View
          style={[styles.barFill, { width: `${totalProgress * 100}%`, backgroundColor: c.accent }]}
          testID="brew-progress"
        />
      </View>

      <View style={styles.steps}>
        {BREW_STEPS.map((s, i) => (
          <View
            key={s.label}
            style={[
              styles.stepCell,
              { backgroundColor: c.surfaceMuted, borderColor: c.border },
              i === stepIndex && running && { borderColor: c.accent },
            ]}
          >
            <Text style={[styles.stepLabel, { color: c.foreground }]}>
              {i + 1}. {s.label}
              <Text style={{ opacity: 0.4 }}>  {s.seconds}s</Text>
            </Text>
            <Text style={[styles.stepNote, { color: c.foreground, opacity: 0.6 }]}>{s.note}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.mantraBox, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
        <Text style={[styles.mantra, { color: c.foreground, opacity: 0.8 }]}>"{mantra}"</Text>
      </View>

      <CelebrationFx visible={celebrating} />

      <View style={styles.footer}>
        <Text style={[styles.stepCount, { color: c.foreground, opacity: 0.5 }]}>
          Step {stepIndex + 1} of {BREW_STEPS.length}
          {running ? ` · ${Math.round(stepProgress * 100)}% through this pour` : ""}
        </Text>
        <View style={styles.buttonRow}>
          {running ? (
            <TouchableOpacity
              style={[styles.button, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}
              onPress={() => setRunning(false)}
              testID="brew-pause"
            >
              <Text style={[styles.buttonLabel, { color: c.foreground }]}>Pause</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.button, { borderColor: c.primary, backgroundColor: `${c.primary}1a` }]}
              onPress={start}
              testID="brew-start"
            >
              <Text style={[styles.buttonLabel, { color: c.primary }]}>
                {complete ? "Brew again" : elapsed > 0 ? "Resume" : "Begin brew"}
              </Text>
            </TouchableOpacity>
          )}
          {elapsed > 0 && (
            <TouchableOpacity
              style={[styles.button, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}
              onPress={reset}
              testID="brew-reset"
            >
              <Text style={[styles.buttonLabel, { color: c.foreground }]}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    card: {
      borderRadius: 12,
      borderWidth: 1,
      padding: 16,
      marginVertical: 8,
      gap: 12,
    },
    tag: {
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 1,
      opacity: 0.6,
    },
    title: {
      fontSize: 18,
      fontWeight: "bold",
      marginTop: -6,
      fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    },
    timerBlock: {
      alignItems: "center",
      gap: 4,
    },
    timer: {
      fontSize: 34,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    status: {
      fontSize: 13,
      opacity: 0.7,
    },
    barBg: {
      height: 8,
      width: "100%",
      borderRadius: 4,
      overflow: "hidden",
    },
    barFill: {
      height: "100%",
      borderRadius: 4,
    },
    steps: {
      gap: 8,
    },
    stepCell: {
      borderRadius: 8,
      borderWidth: 1,
      padding: 10,
      gap: 4,
    },
    stepLabel: {
      fontSize: 12,
      fontWeight: "600",
    },
    stepNote: {
      fontSize: 11,
      lineHeight: 15,
    },
    mantraBox: {
      borderRadius: 8,
      borderWidth: 1,
      padding: 12,
    },
    mantra: {
      fontSize: 13,
      fontStyle: "italic",
      textAlign: "center",
      fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    },
    fxLayer: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: 12,
    },
    particle: {
      position: "absolute",
      top: 0,
      width: 8,
      height: 8,
      borderRadius: 2,
    },
    particleRound: {
      borderRadius: 4,
    },
    particleTall: {
      width: 6,
      height: 10,
    },
    steam: {
      position: "absolute",
      bottom: 0,
      left: "50%",
      width: 10,
      height: 28,
      borderRadius: 9999,
      backgroundColor: c.primary,
      opacity: 0,
    },
    steamOffset: {
      left: "62%",
    },
    footer: {
      gap: 8,
    },
    stepCount: {
      fontSize: 11,
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
    },
    button: {
      borderRadius: 8,
      borderWidth: 1,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    buttonLabel: {
      fontSize: 13,
      fontWeight: "500",
    },
  });
