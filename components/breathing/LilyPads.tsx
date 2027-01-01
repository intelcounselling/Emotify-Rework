import React, { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Reanimated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from "react-native-svg";

// a round leaf with one slit to the middle and a slightly uneven rim
const LEAF = "M0 0L46 -14C50 -2 49 16 40 29C30 43 12 50 -5 48C-24 46 -42 33 -47 14C-52 -6 -44 -27 -29 -38C-12 -50 12 -50 28 -39C33 -36 36 -32 37 -28Z";
const VEINS = [15, 50, 88, 125, 162, 200, 238, 272, 305];

/**
 * x and y are shares of the screen. All sit below the drained waterline (0.4) and to the sides,
 * where the koi passes underneath now and then.
 */
const PADS = [
  { x: 0.13, y: 0.55, size: 104, turn: 20, duration: 9000, flower: true },
  { x: 0.25, y: 0.64, size: 58, turn: 150, duration: 7000, flower: false },
  { x: 0.9, y: 0.68, size: 88, turn: -110, duration: 11000, flower: false },
  { x: 0.92, y: 0.5, size: 50, turn: 75, duration: 8000, flower: false },
];

/** A water lily: two rings of pointed petals round a yellow heart. */
function Lily() {
  return (
    <G transform="translate(-6 10)">
      {[
        { count: 9, length: 22, fill: "#F7BFD0", offset: 0 },
        { count: 7, length: 15, fill: "#FFF3F6", offset: 24 },
      ].map(({ count, length, fill, offset }) =>
        Array.from({ length: count }, (_, i) => (
          <Path
            key={`${length}-${i}`}
            d={`M0 0Q${length * 0.35} ${-length * 0.55} 0 ${-length}Q${-length * 0.35} ${-length * 0.55} 0 0Z`}
            transform={`rotate(${offset + (i * 360) / count})`}
            fill={fill}
            stroke="#DE8AA6"
            strokeWidth={0.6}
          />
        )),
      )}
      <Circle r={4.5} fill="#F2C04A" />
      <Circle r={2} fill="#D89A22" />
    </G>
  );
}

/** The water's own motion: `wave` is how far the front wave has travelled (0..1), `angle` the tilt in radians. */
type Water = { still: boolean; wave: SharedValue<number>; angle: SharedValue<number> };

function Pad({ x, y, size, turn, duration, flower, still, wave, angle }: (typeof PADS)[number] & Water) {
  const { width, height } = useWindowDimensions();
  const drift = useSharedValue(0);
  useEffect(() => {
    if (!still) drift.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [still, duration, drift]);
  // wanders a little on its own, and rides whatever the water does
  const float = useAnimatedStyle(() => {
    // where this pad sits on the passing wave (one wavelength is one screen width, as in Tide)
    const phase = 2 * Math.PI * (x + 0.5 + wave.value);
    return {
      transform: [
        // nudged along by the crest
        { translateX: (drift.value - 0.5) * 22 + Math.cos(phase) * 6 },
        // up and down with the wave, and level with the water when the phone tilts
        { translateY: -Math.sin(phase) * 9 + (x - 0.5) * width * Math.sin(angle.value) },
        // leans down the slope of the wave
        { rotate: `${turn + (drift.value - 0.5) * 24 - Math.cos(phase) * 7}deg` },
      ],
    };
  });

  return (
    <Reanimated.View style={[{ position: "absolute", left: x * width - size / 2, top: y * height - size / 2 }, float]}>
      <Svg width={size} height={size} viewBox="-60 -60 120 120">
        <Defs>
          <RadialGradient id="padShade" cx={0} cy={0} r={52} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#A9C46C" />
            <Stop offset="0.55" stopColor="#7FA552" />
            <Stop offset="1" stopColor="#5C8641" />
          </RadialGradient>
        </Defs>
        {/* shadow in the water under the leaf */}
        <Path d={LEAF} transform="translate(6 9)" fill="#1D4E6B" opacity={0.14} />
        <Path d={LEAF} fill="url(#padShade)" stroke="#A8BE6A" strokeWidth={1.6} />
        {VEINS.map((angle) => (
          <Path key={angle} d="M0 0Q22 -3 42 2M20 -2L32 -10" transform={`rotate(${angle})`} fill="none" stroke="#C4D88C" strokeWidth={0.9} opacity={0.7} />
        ))}
        {/* a bead of water sitting on top */}
        <Ellipse cx={-22} cy={-20} rx={5} ry={4.2} fill="#FFFFFF" opacity={0.4} />
        <Circle cx={-23.5} cy={-21.5} r={1.5} fill="#FFFFFF" />
        {flower && <Lily />}
      </Svg>
    </Reanimated.View>
  );
}

export function LilyPads(water: Water) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {PADS.map((pad) => <Pad key={pad.x} {...pad} {...water} />)}
    </View>
  );
}
