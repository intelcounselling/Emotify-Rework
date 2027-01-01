import React, { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from "react-native-svg";

// one notched petal, its base at 0,0 pointing up
const PETAL = "M0 0C-4 -2-13 -9-12.5 -16C-12 -21.5-7 -24.5-3 -23L0 -19.5L3 -23C7 -24.5 12 -21.5 12.5 -16C13 -9 4 -2 0 0Z";
// stamens: where each filament ends
const STAMENS = [[-7, -6], [-3, -10], [2, -11], [7, -7], [9, -1], [5, 6], [-1, 9], [-7, 5], [-10, -1], [2, -5]];

/** `squash` under 1 turns the flower away from us, so they don't all face the same way. */
const BLOSSOMS = [
  { x: 168, y: 20, size: 0.62, turn: 30, squash: 0.65 },
  { x: 176, y: 44, size: 0.8, turn: -10, squash: 0.95 },
  { x: 150, y: 34, size: 0.9, turn: 14, squash: 0.9 },
  { x: 78, y: 30, size: 0.62, turn: -40, squash: 0.7 },
  { x: 96, y: 42, size: 0.82, turn: 22, squash: 0.95 },
  { x: 118, y: 66, size: 0.55, turn: 60, squash: 0.6 },
  { x: 126, y: 104, size: 0.74, turn: -22, squash: 0.9 },
  { x: 108, y: 94, size: 0.6, turn: 45, squash: 0.7 },
  { x: 60, y: 76, size: 0.85, turn: -8, squash: 0.92 },
  { x: 40, y: 88, size: 0.58, turn: 35, squash: 0.65 },
];

// stalk from the wood to the bud, and which way the bud points
const BUDS = [
  { x: 30, y: 66, turn: -70, stalk: "M52 78Q42 70 32 67" },
  { x: 58, y: 18, turn: -50, stalk: "M82 36Q68 28 60 20" },
  { x: 138, y: 118, turn: 165, stalk: "M127 94Q138 104 138 116" },
  { x: 46, y: 104, turn: -135, stalk: "M58 82Q46 90 46 102" },
];

const LEAF = "M0 0C5 -4 13 -5 20 0C13 5 5 4 0 0Z";
const LEAVES = ["translate(128 40) rotate(-118)", "translate(84 72) rotate(140) scale(0.85)", "translate(114 82) rotate(20) scale(0.75)"];

// x is a share of the screen width, delay a share of the fall
const FALLING = [
  { x: 0.82, delay: 0, duration: 17000, size: 0.65 },
  { x: 0.62, delay: 0.45, duration: 21000, size: 0.52 },
  { x: 0.9, delay: 0.7, duration: 19000, size: 0.46 },
  { x: 0.3, delay: 0.25, duration: 23000, size: 0.58 },
  { x: 0.12, delay: 0.85, duration: 18000, size: 0.44 },
  { x: 0.74, delay: 0.12, duration: 26000, size: 0.4 },
];

/** Deeper pink at the heart, nearly white at the tips. */
function Shade({ id }: { id: string }) {
  return (
    <Defs>
      <RadialGradient id={id} cx={0} cy={0} r={24} gradientUnits="userSpaceOnUse">
        <Stop offset="0" stopColor="#D9537F" />
        <Stop offset="0.3" stopColor="#F2A0BA" />
        <Stop offset="0.65" stopColor="#FCD6E1" />
        <Stop offset="1" stopColor="#FFF4F6" />
      </RadialGradient>
    </Defs>
  );
}

function Blossom({ x, y, size, turn, squash }: (typeof BLOSSOMS)[number]) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${turn}) scale(${size} ${size * squash})`}>
      {[0, 72, 144, 216, 288].map((angle, i) => (
        // uneven lengths and gaps, so no two petals match
        <G key={angle} transform={`rotate(${angle + (i % 2) * 5}) scale(1 ${1 - (i % 3) * 0.06})`}>
          <Path d={PETAL} fill="url(#petalShade)" stroke="#E295AE" strokeWidth={0.7} />
          <Path d="M0 -4Q-1 -10 0 -17M-1 -7Q-4 -11-5 -15M1 -7Q4 -11 5 -15" fill="none" stroke="#E08AA6" strokeWidth={0.5} opacity={0.6} />
        </G>
      ))}
      <Circle r={3.4} fill="#B83C64" />
      <Path d={STAMENS.map(([sx, sy]) => `M0 0Q${sx * 0.3} ${sy * 0.7} ${sx} ${sy}`).join("")} fill="none" stroke="#C25A7E" strokeWidth={0.7} />
      {STAMENS.map(([sx, sy]) => <Circle key={`${sx},${sy}`} cx={sx} cy={sy} r={1.3} fill="#E9B23C" />)}
    </G>
  );
}

function Petal({ x, delay, duration, size }: (typeof FALLING)[number]) {
  const { width, height } = useWindowDimensions();
  const fall = useSharedValue(0);
  useEffect(() => {
    fall.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1);
  }, [fall, duration]);
  const drift = useAnimatedStyle(() => {
    const t = (fall.value + delay) % 1;
    const sway = Math.sin(t * 11 + delay * 6);
    return {
      opacity: Math.min(1, t * 8, (1 - t) * 8),
      transform: [
        { perspective: 300 },
        { translateX: x * width + sway * 30 - t * 55 },
        // lingers at the end of each swing, then drops
        { translateY: t * height + Math.cos(t * 22 + delay * 12) * 7 },
        { rotate: `${sway * 55 + t * 200}deg` },
        { rotateX: `${t * 1300 + delay * 360}deg` },
        { rotateY: `${sway * 50}deg` },
      ],
    };
  });
  return (
    <Reanimated.View style={[styles.petal, drift]}>
      <Svg width={28 * size} height={27 * size} viewBox="-14 -26 28 27">
        <Shade id="fallShade" />
        <Path d={PETAL} fill="url(#fallShade)" stroke="#E295AE" strokeWidth={0.8} />
      </Svg>
    </Reanimated.View>
  );
}

/** A cherry branch in the top corner and petals drifting down. `still` keeps just the branch. */
export function Sakura({ still }: { still: boolean }) {
  const breeze = useSharedValue(0);
  useEffect(() => {
    if (!still) breeze.value = withRepeat(withTiming(1, { duration: 4500, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [still, breeze]);
  const sway = useAnimatedStyle(() => ({ transform: [{ rotate: `${(breeze.value - 0.5) * 2}deg` }] }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Reanimated.View style={[styles.branch, sway]}>
        <Svg width={190} height={133} viewBox="0 0 200 140">
          <Shade id="petalShade" />
          {/* wood: thick at the screen edge, tapering into crooked twigs */}
          <Path
            d="M206 4C188 14 172 22 154 27C140 31 130 44 112 49C96 53 88 66 72 72C62 76 54 77 44 84C55 82 66 83 76 79C92 74 102 62 118 59C136 55 146 44 160 40C178 35 192 31 206 28Z"
            fill="#5E4038"
          />
          <G fill="none" stroke="#5E4038" strokeLinecap="round" strokeLinejoin="round">
            <Path d="M118 55L122 68L118 78L127 92" strokeWidth={3.6} />
            <Path d="M110 51L100 42L84 37L76 30" strokeWidth={3} />
          </G>
          {/* light along the top, and the short cross bands of cherry bark */}
          <Path d="M204 9C186 18 172 25 156 30C142 34 130 47 112 52C98 56 88 68 74 74" fill="none" stroke="#9C776A" strokeWidth={2} strokeLinecap="round" />
          <Path d="M186 20l3 7M168 27l2 7M141 38l3 6M122 50l2 7M95 62l3 6M80 72l2 5" stroke="#C3A093" strokeWidth={1.2} strokeLinecap="round" />

          {LEAVES.map((transform) => (
            <G key={transform} transform={transform}>
              <Path d={LEAF} fill="#93A35C" />
              <Path d="M1 0Q9 -1 18 0" fill="none" stroke="#6F7E40" strokeWidth={0.7} />
            </G>
          ))}
          {BUDS.map(({ x, y, turn, stalk }) => (
            <G key={stalk}>
              <Path d={stalk} fill="none" stroke="#7D6A3E" strokeWidth={1.3} strokeLinecap="round" />
              <G transform={`translate(${x} ${y}) rotate(${turn})`}>
                <Ellipse cx={0} cy={-6} rx={4.2} ry={6.4} fill="#E57A9C" />
                <Path d="M-1 -11Q3 -8 2 -2" fill="none" stroke="#F6B6CA" strokeWidth={1.6} strokeLinecap="round" />
                <Path d="M-4 -5Q-4 1 0 2Q4 1 4 -5L1.5 -2L0 -6L-1.5 -2Z" fill="#7D6A3E" />
              </G>
            </G>
          ))}
          {BLOSSOMS.map((blossom) => <Blossom key={`${blossom.x},${blossom.y}`} {...blossom} />)}
        </Svg>
      </Reanimated.View>
      {!still && FALLING.map((petal) => <Petal key={petal.x} {...petal} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  branch: { position: "absolute", top: 0, right: 0, transformOrigin: "100% 0%" },
  petal: { position: "absolute", left: 0, top: 0 },
});
