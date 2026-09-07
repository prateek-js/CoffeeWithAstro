import React, { useEffect, useRef } from "react";
import { StyleSheet, View, Text, Animated, Easing, Platform } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";

export function AnimatedSolarSystemSplash() {
  const { theme } = useTheme();

  // Animated values for planet rotation (0 to 1 represents 360 degrees)
  const orbit1Val = useRef(new Animated.Value(0)).current;
  const orbit2Val = useRef(new Animated.Value(0)).current;
  const orbit3Val = useRef(new Animated.Value(0)).current;

  // Animated value for central star pulsing
  const pulseVal = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Rotation animations
    const createRotation = (animatedValue: Animated.Value, duration: number) => {
      return Animated.loop(
        Animated.timing(animatedValue, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
    };

    // Sun pulsing animation
    const createPulse = () => {
      return Animated.loop(
        Animated.sequence([
          Animated.timing(pulseVal, {
            toValue: 1.25,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseVal, {
            toValue: 1.0,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
    };

    const rotation1 = createRotation(orbit1Val, 5000);
    const rotation2 = createRotation(orbit2Val, 9500);
    const rotation3 = createRotation(orbit3Val, 16000);
    const pulse = createPulse();

    Animated.parallel([rotation1, rotation2, rotation3, pulse]).start();

    return () => {
      rotation1.stop();
      rotation2.stop();
      rotation3.stop();
      pulse.stop();
    };
  }, [orbit1Val, orbit2Val, orbit3Val, pulseVal]);

  // Interpolate rotation values to string degrees
  const rotate1 = orbit1Val.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const rotate2 = orbit2Val.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const rotate3 = orbit3Val.interpolate({
    inputRange: [0, 1],
    outputRange: ["360deg", "0deg"], // Outer planet rotates retrograde!
  });

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Moving Solar System Canvas */}
      <View style={styles.systemContainer}>
        {/* Background static SVG for Orbit lines and Sun */}
        <Svg width={300} height={300} viewBox="0 0 300 300" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={theme.colors.accent} stopOpacity={0.4} />
              <Stop offset="100%" stopColor={theme.colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* Orbit 1 Line */}
          <Circle
            cx={150}
            cy={150}
            r={50}
            fill="none"
            stroke={theme.colors.border}
            strokeWidth={1}
            strokeDasharray="3, 4"
            opacity={0.35}
          />

          {/* Orbit 2 Line */}
          <Circle
            cx={150}
            cy={150}
            r={85}
            fill="none"
            stroke={theme.colors.border}
            strokeWidth={1}
            strokeDasharray="2, 3"
            opacity={0.3}
          />

          {/* Orbit 3 Line */}
          <Circle
            cx={150}
            cy={150}
            r={120}
            fill="none"
            stroke={theme.colors.border}
            strokeWidth={1}
            strokeDasharray="4, 5"
            opacity={0.2}
          />
        </Svg>

        {/* Pulsing Sun */}
        <Animated.View style={[styles.centerSun, { transform: [{ scale: pulseVal }] }]}>
          <Svg width={60} height={60} viewBox="0 0 60 60">
            <Circle cx={30} cy={30} r={28} fill="url(#sun-glow)" />
            <Circle cx={30} cy={30} r={8} fill={theme.colors.accent} opacity={0.8} />
          </Svg>
        </Animated.View>

        {/* Orbit 1 Rotating Wrapper and Planet */}
        <Animated.View
          style={[
            styles.orbitWrapper,
            {
              width: 100,
              height: 100,
              transform: [{ rotate: rotate1 }],
            },
          ]}
        >
          <View style={[styles.planet, { backgroundColor: theme.colors.primary, width: 7, height: 7, top: -3.5 }]} />
        </Animated.View>

        {/* Orbit 2 Rotating Wrapper and Planet */}
        <Animated.View
          style={[
            styles.orbitWrapper,
            {
              width: 170,
              height: 170,
              transform: [{ rotate: rotate2 }],
            },
          ]}
        >
          <View style={[styles.planet, { backgroundColor: theme.colors.accent, width: 10, height: 10, top: -5 }]} />
        </Animated.View>

        {/* Orbit 3 Rotating Wrapper and Planet with its own sub-moon! */}
        <Animated.View
          style={[
            styles.orbitWrapper,
            {
              width: 240,
              height: 240,
              transform: [{ rotate: rotate3 }],
            },
          ]}
        >
          <View
            style={[styles.planet, { backgroundColor: theme.colors.foreground, width: 14, height: 14, top: -7, opacity: 0.85 }]}
          >
            {/* Small sub-moon */}
            <View
              style={[
                styles.subMoon,
                {
                  backgroundColor: theme.colors.primary,
                  transform: [{ translateX: 11 }, { translateY: 0 }],
                },
              ]}
            />
          </View>
        </Animated.View>
      </View>

      {/* Brand & Status Text */}
      <View style={styles.textContainer}>
        <Text style={[styles.brandText, { color: theme.colors.foreground }]}>
          CoffeeWithAstro
        </Text>
        <Text style={[styles.subtitleText, { color: theme.colors.foreground, opacity: 0.6 }]}>
          Aligning your cosmic brew...
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  systemContainer: {
    width: 300,
    height: 300,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  centerSun: {
    position: "absolute",
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
  },
  orbitWrapper: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  planet: {
    borderRadius: 9999,
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
  },
  subMoon: {
    width: 4,
    height: 4,
    borderRadius: 2,
    position: "absolute",
    opacity: 0.6,
  },
  textContainer: {
    marginTop: 40,
    alignItems: "center",
  },
  brandText: {
    fontSize: 24,
    fontWeight: "bold",
    fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    letterSpacing: 0.5,
  },
  subtitleText: {
    fontSize: 13,
    marginTop: 8,
    fontStyle: "italic",
    letterSpacing: 0.25,
  },
});
