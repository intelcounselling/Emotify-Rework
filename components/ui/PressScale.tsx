import React from "react";
import { Pressable, PressableProps, StyleProp, ViewStyle } from "react-native";
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable);

/** A button that dips slightly while held. `bouncy` squashes further and springs past on release. */
export function PressScale({ style, bouncy, ...props }: Omit<PressableProps, "style"> & { style: StyleProp<ViewStyle>; bouncy?: boolean }) {
  const scale = useSharedValue(1);
  const dip = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...props}
      style={[style, dip]}
      onPressIn={() => { scale.value = withSpring(bouncy ? 0.9 : 0.96, bouncy ? { damping: 15, stiffness: 400 } : undefined); }}
      onPressOut={() => { scale.value = withSpring(1, bouncy ? { damping: 7, stiffness: 300, mass: 0.6 } : undefined); }}
    />
  );
}
