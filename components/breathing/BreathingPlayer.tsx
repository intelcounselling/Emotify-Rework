/**
 * Canonical Accessible Breathing Player
 * Priority 9 Step 4B - Single Reusable UI Component
 *
 * Implements WCAG AA accessibility, screen reader live regions, reduced motion compliance,
 * optional tactile haptic pacing, and resilient backend persistence.
 */

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  AccessibilityInfo,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Colors } from "@/constants/Colors";
import { Theme } from "@/constants/Theme";
import { PressScale } from "@/components/ui/PressScale";
import {
  BreathingPhase,
  BreathingProtocol,
  BREATHING_PROTOCOLS,
} from "@/constants/BreathingProtocols";
import {
  useBreathingEngine,
  BreathingSessionResult,
} from "@/hooks/useBreathingEngine";

export interface BreathingPlayerProps {
  protocol?: BreathingProtocol;
  sourceType?: string;
  attemptId?: any;
  triageId?: any;
  targetCycles?: number;
  targetDurationSeconds?: number;
  autoStart?: boolean;
  onComplete?: (result: BreathingSessionResult) => void;
  onClose?: () => void;
  title?: string;
  subtitle?: string;
  themeColor?: string;
  enableHaptics?: boolean;
  /** Pass a value to draw the breath yourself (1 = empty, 1.45 = full); the player then shows only words and controls. */
  breath?: Animated.Value;
  /** The current stage, and whether it is running (false while paused or finished). */
  onStage?: (stage: BreathingPhase, moving: boolean) => void;
}

/** One bar per breath, filling smoothly between the clock's ticks; the current one swells. */
function CycleBars({ count, done, pulsing }: { count: number; done: number; pulsing: boolean }) {
  const fill = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const current = Math.min(count - 1, Math.max(0, Math.floor(done)));

  useEffect(() => {
    // ponytail: the engine ticks once a second, so each tick is eased over one second
    Animated.timing(fill, { toValue: done, duration: 1000, easing: Easing.linear, useNativeDriver: false }).start();
  }, [done, fill]);

  useEffect(() => {
    if (!pulsing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.25, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [pulsing, current, pulse]);

  return (
    <View style={styles.cycleBars}>
      {Array.from({ length: count }, (_, i) => (
        <Animated.View key={i} style={[styles.cycleBar, i === current && { transform: [{ scaleY: pulse }] }]}>
          <Animated.View
            style={{
              height: "100%",
              borderRadius: 5,
              backgroundColor: "#8B7FD0",
              width: fill.interpolate({ inputRange: [i, i + 1], outputRange: ["0%", "100%"], extrapolate: "clamp" }),
            }}
          />
        </Animated.View>
      ))}
    </View>
  );
}

export function BreathingPlayer({
  protocol = BREATHING_PROTOCOLS.paced_444,
  sourceType = "self_initiated",
  attemptId,
  triageId,
  targetCycles,
  targetDurationSeconds,
  autoStart = true,
  onComplete,
  onClose,
  title,
  subtitle,
  themeColor = "#33302D",
  enableHaptics = true,
  breath,
  onStage,
}: BreathingPlayerProps) {
  const logSessionMutation = useMutation(api.breathing.logSession);

  // Accessibility state
  const [reduceMotion, setReduceMotion] = useState<boolean>(false);
  const [screenReaderAnnouncement, setScreenReaderAnnouncement] = useState<string>("");

  // Animation values
  const scaleAnim = useRef(breath ?? new Animated.Value(1)).current;
  const hasLoggedRef = useRef<boolean>(false);

  // Check reduced motion setting
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      sub?.remove();
    };
  }, []);

  // Safe haptic feedback trigger
  const triggerHaptic = (phase: BreathingPhase) => {
    if (!enableHaptics || reduceMotion) return;
    try {
      if (phase === "INHALE") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      } else if (phase === "HOLD" || phase === "REST") {
        Haptics.selectionAsync().catch(() => {});
      } else if (phase === "EXHALE") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch {
      // Haptics optional; ignore if unavailable
    }
  };

  const tap = () => {
    if (enableHaptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  // Safe persistence handler (offline resilient)
  const persistSession = async (result: BreathingSessionResult) => {
    if (hasLoggedRef.current) return;
    hasLoggedRef.current = true;

    try {
      await logSessionMutation({
        protocolId: result.protocolId,
        protocolName: result.protocolName,
        sourceType,
        startedAt: result.startedAt,
        completedAt: result.completedAt,
        durationSeconds: result.durationSeconds,
        cyclesCompleted: result.cyclesCompleted,
        targetCycles: result.targetCycles,
        status: result.status,
        attemptId: attemptId ?? undefined,
        triageId: triageId ?? undefined,
      });
    } catch (persistErr) {
      // Local session completion is NOT invalidated if network persistence fails
      console.warn("Breathing persistence deferred/offline:", persistErr);
    }
  };

  // Phase transition visual and sensory handler
  const handlePhaseChange = (newPhase: BreathingPhase, cycleIndex: number) => {
    triggerHaptic(newPhase);

    // Announce to screen reader
    const phaseLabel = protocol.phaseLabels[newPhase];
    const announcement = `${phaseLabel.accessibilityVoice}. Cycle ${cycleIndex} of ${engine.targetCycles}.`;
    setScreenReaderAnnouncement(announcement);

    if (reduceMotion) {
      scaleAnim.setValue(1);
      return;
    }

    // Drive fluid animation according to phase
    const phaseDurationMs =
      newPhase === "INHALE"
        ? protocol.inhaleSeconds * 1000
        : newPhase === "HOLD"
          ? protocol.holdSeconds * 1000
          : newPhase === "EXHALE"
            ? protocol.exhaleSeconds * 1000
            : protocol.restSeconds * 1000;

    if (newPhase === "INHALE") {
      Animated.timing(scaleAnim, {
        toValue: 1.45,
        duration: Math.max(300, phaseDurationMs),
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start();
    } else if (newPhase === "EXHALE") {
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: Math.max(300, phaseDurationMs),
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start();
    }
  };

  const handleComplete = (result: BreathingSessionResult) => {
    persistSession(result);
    onComplete?.(result);
  };

  const handleStop = (result: BreathingSessionResult) => {
    if (result.status === "partial") {
      persistSession(result);
    }
    onClose?.();
  };

  // Core canonical engine
  const engine = useBreathingEngine({
    protocol,
    targetCycles,
    targetDurationSeconds,
    autoStart,
    onPhaseChange: handlePhaseChange,
    onComplete: handleComplete,
    onStop: handleStop,
  });

  const activePhaseConfig = protocol.phaseLabels[engine.phase];
  const isRunning = engine.state === "ACTIVE";
  useEffect(() => {
    onStage?.(engine.phase, isRunning);
  }, [engine.phase, isRunning, onStage]);
  const isPaused = engine.state === "PAUSED";
  const isComplete = engine.state === "COMPLETED";

  return (
    <View
      style={[styles.container, breath && styles.fill]}
      accessible={true}
      accessibilityRole="none"
      accessibilityLabel={`Guided breathing: ${protocol.name}`}
    >
      {/* Hidden live region for screen reader announcements */}
      <View
        accessibilityLiveRegion="assertive"
        accessibilityRole="alert"
        style={styles.srOnly}
      >
        <Text>{screenReaderAnnouncement}</Text>
      </View>

      {breath ? (
        <>
          <View
            style={styles.words}
            accessible={true}
            accessibilityLabel={`${activePhaseConfig.display}. ${engine.phaseTimeRemainingSeconds} seconds remaining in this phase.`}
          >
            <Text style={styles.bigPhase}>{isComplete ? "Done" : activePhaseConfig.display}</Text>
            <Text style={[styles.progressText, styles.onWater]}>
              {Math.floor(engine.sessionRemainingSeconds / 60)}:
              {(engine.sessionRemainingSeconds % 60).toString().padStart(2, "0")} left
            </Text>
          </View>
          <View style={styles.fill} />
        </>
      ) : (
        <>
          {/* Header Info */}
          <View style={styles.header}>
            <Text style={styles.title}>{title || protocol.name}</Text>
            <Text style={styles.subtitle}>
              {subtitle || activePhaseConfig.instruction}
            </Text>
          </View>

          {/* Pacer: a soft disc grows to meet the outline on the in-breath and settles on the out-breath */}
          <View style={styles.visualContainer}>
            <View style={styles.guide} />
            <Animated.View
              style={[styles.disc, { transform: [{ scale: scaleAnim.interpolate({ inputRange: [1, 1.45], outputRange: [0.68, 1] }) }] }]}
            />
            <View
              style={styles.core}
              accessible={true}
              accessibilityLabel={`${activePhaseConfig.display}. ${engine.phaseTimeRemainingSeconds} seconds remaining in this phase.`}
            >
              <Text style={[styles.phaseTitle, { color: themeColor }]}>
                {isComplete ? "Done" : activePhaseConfig.display}
              </Text>
              {!isComplete && <Text style={styles.phaseCountdown}>{engine.phaseTimeRemainingSeconds}</Text>}
            </View>
          </View>

          <CycleBars
            count={engine.targetCycles}
            done={
              isComplete
                ? engine.targetCycles
                : engine.targetCycles -
                  engine.sessionRemainingSeconds /
                    (protocol.inhaleSeconds + protocol.holdSeconds + protocol.exhaleSeconds + protocol.restSeconds)
            }
            pulsing={isRunning && !reduceMotion}
          />
          <Text style={styles.timeLeft}>
            {Math.floor(engine.sessionRemainingSeconds / 60)}:
            {(engine.sessionRemainingSeconds % 60).toString().padStart(2, "0")}
          </Text>
          <Text style={styles.progressText}>
            left, breath {engine.currentCycleIndex} of {engine.targetCycles}
          </Text>
        </>
      )}

      {/* Primary Control Buttons */}
      <View style={styles.controlsRow}>
        {isRunning && (
          <PressScale bouncy
            style={[styles.controlBtn, { backgroundColor: themeColor }]}
            onPress={() => { tap(); engine.pause(); }}
            accessibilityRole="button"
            accessibilityLabel="Pause breathing exercise"
            accessibilityHint="Pauses the exercise timer and animation"
          >
            <Ionicons name="pause" size={22} color="#FFFFFF" />
            <Text style={[styles.controlBtnText, { color: "#FFFFFF" }]}>Pause</Text>
          </PressScale>
        )}

        {isPaused && (
          <PressScale bouncy
            style={[styles.controlBtn, { backgroundColor: themeColor }]}
            onPress={() => { tap(); engine.resume(); }}
            accessibilityRole="button"
            accessibilityLabel="Resume breathing exercise"
            accessibilityHint="Resumes the exercise timer"
          >
            <Ionicons name="play" size={22} color="#FFFFFF" />
            <Text style={[styles.controlBtnText, { color: "#FFFFFF" }]}>
              Resume
            </Text>
          </PressScale>
        )}

        <PressScale bouncy
          style={[styles.controlBtn, { backgroundColor: isComplete ? themeColor : "transparent" }]}
          onPress={() => {
            tap();
            engine.stop();
            onClose?.();
          }}
          accessibilityRole="button"
          accessibilityLabel={isComplete ? "Done" : "Stop and Exit"}
          accessibilityHint="Ends the breathing session"
        >
          <Text style={[styles.controlBtnText, { color: isComplete ? "#FFFFFF" : breath ? "#1F1D1B" : "#55504B" }]}>
            {isComplete ? "Done" : "End session"}
          </Text>
        </PressScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: Theme.spacing.lg,
    width: "100%",
  },
  fill: {
    flex: 1,
  },
  words: {
    alignItems: "center",
    marginTop: 48,
  },
  bigPhase: {
    fontFamily: Theme.fontFamily.bold,
    fontSize: 48,
    color: "#33302D",
    marginBottom: 4,
  },
  srOnly: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
    overflow: "hidden",
  },
  header: {
    alignItems: "center",
    marginBottom: Theme.spacing.xl,
  },
  title: {
    fontFamily: Theme.fontFamily.bold,
    fontSize: Theme.fontSize.xl,
    color: "#33302D",
    textAlign: "center",
  },
  subtitle: {
    fontFamily: Theme.fontFamily.regular,
    fontSize: Theme.fontSize.md,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: 6,
    paddingHorizontal: 20,
  },
  visualContainer: {
    width: 300,
    height: 280,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Theme.spacing.xl,
  },
  guide: {
    position: "absolute",
    width: 256,
    height: 256,
    borderRadius: 128,
    borderWidth: 2,
    borderColor: "#D5D0F2",
  },
  disc: {
    position: "absolute",
    width: 236,
    height: 236,
    borderRadius: 118,
    backgroundColor: "#FBD9C0",
  },
  core: {
    alignItems: "center",
  },
  phaseTitle: {
    fontFamily: Theme.fontFamily.bold,
    fontSize: 28,
  },
  phaseCountdown: {
    fontFamily: Theme.fontFamily.medium,
    fontSize: Theme.fontSize.xxl,
    color: "#33302D",
  },
  cycleBars: {
    flexDirection: "row",
    gap: 8,
    width: "70%",
  },
  cycleBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#EFE9E1",
  },
  timeLeft: {
    fontFamily: Theme.fontFamily.bold,
    fontSize: 30,
    color: "#33302D",
    textAlign: "center",
    marginTop: 14,
    fontVariant: ["tabular-nums"],
  },
  // dark enough to read on the pond's teal water
  onWater: { color: "#1F1D1B" },
  progressText: {
    fontFamily: Theme.fontFamily.medium,
    fontSize: Theme.fontSize.md,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  controlsRow: {
    alignItems: "center",
    marginTop: Theme.spacing.lg,
    width: "100%",
    gap: 10,
  },
  controlBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: Theme.borderRadius.full,
    minWidth: 180,
    minHeight: 52,
    gap: 6,
  },
  controlBtnText: {
    fontFamily: Theme.fontFamily.bold,
    fontSize: Theme.fontSize.md,
    color: "#33302D",
  },
});
