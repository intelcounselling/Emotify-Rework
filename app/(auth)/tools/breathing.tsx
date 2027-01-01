import React, { useCallback, useRef, useState } from "react";
import { Animated, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BreathingPlayer } from "@/components/breathing/BreathingPlayer";
import { Tide } from "@/components/breathing/Tide";
import { BreathingPhase, BREATHING_PROTOCOLS } from "@/constants/BreathingProtocols";
import { Theme } from "@/constants/Theme";
import { useSystemBarShade } from "@/components/ui/useSystemBarShade";

export default function BreathingScreen() {
  const breath = useRef(new Animated.Value(1)).current;
  const [now, setNow] = useState<{ stage: BreathingPhase; moving: boolean }>({ stage: "INHALE", moving: false });
  const onStage = useCallback((stage: BreathingPhase, moving: boolean) => setNow({ stage, moving }), []);
  const router = useRouter();
  const bars = useSystemBarShade();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <Tide breath={breath} stage={now.stage} moving={now.moving} seconds={BREATHING_PROTOCOLS.box_4444.inhaleSeconds} />
      <ScrollView onScroll={bars.onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never" contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} accessibilityRole="button">
          <Ionicons name="chevron-back" size={22} color="#33302D" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <View style={styles.playerCard}>
          <BreathingPlayer
            protocol={BREATHING_PROTOCOLS.box_4444}
            sourceType="self_initiated"
            breath={breath}
            onStage={onStage}
            onClose={() => router.back()}
          />
        </View>
      </ScrollView>
      {bars.shade("#FDFBF6")}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FDFBF6", overflow: "hidden" },
  content: { flexGrow: 1, paddingHorizontal: Theme.spacing.md },
  backButton: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", paddingVertical: 10, paddingRight: 12 },
  backText: { color: "#33302D", fontFamily: Theme.fontFamily.bold, fontSize: Theme.fontSize.sm },
  playerCard: {
    flex: 1,
    minHeight: 420,
  },
});
