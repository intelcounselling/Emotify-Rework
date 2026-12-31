import React from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Theme } from "@/constants/Theme";

/** A line of the script: faded until the voice reaches each word, which then eases up into view. */
export function SpokenText({ text, spoken, small }: { text: string; spoken: number; small?: boolean }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={text}>
      {text.split(" ").map((word, i) => (
        <Animated.Text
          key={`${text}${i}`}
          style={[
            styles.word,
            small && styles.small,
            {
              opacity: i < spoken ? 1 : 0.16,
              transform: [{ translateY: i < spoken ? 0 : 5 }],
              transitionProperty: ["opacity", "transform"],
              transitionDuration: 700,
              transitionTimingFunction: "ease-out",
            },
          ]}
        >
          {word}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 5 },
  word: { fontFamily: Theme.fontFamily.medium, fontSize: 18, lineHeight: 28, color: "#33302D" },
  small: { fontSize: 16, lineHeight: 24 },
});
