import React, { useEffect } from "react";
import { Animated, StyleSheet, useWindowDimensions, View } from "react-native";
import Reanimated, {
  Easing,
  SensorType,
  SharedValue,
  useAnimatedSensor,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { BreathingPhase } from "@/constants/BreathingProtocols";
import { Koi } from "@/components/breathing/Koi";
import { Sakura } from "@/components/breathing/Sakura";
import { LilyPads } from "@/components/breathing/LilyPads";

const CREST = 12;
const MAX_TILT = 0.35; // radians, about 20 degrees

/** 0 to 1, once per wavelength, forever. */
function useDrift(duration: number, still: boolean) {
  const shift = useSharedValue(0);
  useEffect(() => {
    if (!still) shift.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1);
  }, [still, duration, shift]);
  return shift;
}

/** One sheet of water whose waves drift sideways forever. `period` is one wavelength. */
function Wave({ period, width, height, color, shift, reverse, lift }: {
  period: number; width: number; height: number; color: string;
  shift: SharedValue<number>; reverse?: boolean; lift: number;
}) {
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateX: -period * (reverse ? 1 - shift.value : shift.value) }],
  }));

  // one extra wavelength so the loop has no seam
  const total = width + period;
  const half = period / 2;
  const crests = `q ${half / 2} ${-CREST} ${half} 0 ` + `t ${half} 0 `.repeat(Math.ceil(total / half));
  return (
    <Reanimated.View style={[styles.sheet, { top: -lift, width: total }, drift]}>
      <Svg width={total} height={height}>
        <Path d={`M0 ${CREST} ${crests}V ${height} H 0 Z`} fill={color} />
      </Svg>
    </Reanimated.View>
  );
}

/**
 * Blue water that fills the screen on the in-breath and drains on the out-breath,
 * stays level with the ground when the phone is tilted, and carries one koi.
 */
export function Tide({ breath, stage, moving, seconds }: {
  breath: Animated.Value; stage: BreathingPhase; moving: boolean; seconds: number;
}) {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 40 });

  const angle = useDerivedValue(() => {
    // Reanimated reports gravity the iOS way on both platforms: +x when the right edge is lower
    const lean = Math.asin(Math.max(-1, Math.min(1, gravity.sensor.value.x / 9.81)));
    // a soft spring: a little slosh, no jitter
    return withSpring(still ? 0 : -Math.max(-MAX_TILT, Math.min(MAX_TILT, lean)), { damping: 12, stiffness: 25 });
  });
  const tilt = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}rad` }] }));
  const front = useDrift(14000, still);
  const back = useDrift(19000, still);

  const range = (from: number, to: number) => breath.interpolate({ inputRange: [1, 1.45], outputRange: [from, to] });
  // full breath lifts the surface above the screen, even at full tilt; empty stays above the diving koi's tail
  const level = range(height * 0.4, -(Math.sin(MAX_TILT) * width) / 2 - CREST * 2);
  // twice the screen wide, so tilting never shows the edges; tall enough to cover the bottom when tilted
  const sheet = { period: width, width: width * 2, height: height * 1.4 };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: level }] }]}>
        <Reanimated.View style={[{ position: "absolute", left: -width / 2, width: width * 2, height: sheet.height, transformOrigin: "50% 0%" }, tilt]}>
          <Wave {...sheet} color="#B4D6DB" lift={12} shift={back} reverse />
          <Wave {...sheet} color="#69ADB8" lift={0} shift={front} />
        </Reanimated.View>
      </Animated.View>
      <Koi stage={stage} moving={moving} seconds={seconds} still={still} />
      {/* the pads are lifted part of the way by the rising water, so they stay on screen */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: range(0, -height * 0.12) }] }]}>
        <LilyPads still={still} wave={front} angle={angle} />
      </Animated.View>
      <Sakura still={still} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0 },
});
