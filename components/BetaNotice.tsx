import React, { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import { useLanguage } from "@/context/LanguageContext";
import { Theme } from "@/constants/Theme";
import { CRISIS_RESOURCES, EMERGENCY_DIAL_URL, HELPLINE_DIAL_URL } from "@/common/crisisResources";
import { BETA_NOTICE_KEY, isBetaBuild } from "@/common/beta";
import { PopupModal } from "@/components/ui/PopupModal";
import { Buddy } from "@/components/svg/Buddy";

const POINTS = [
  { key: "testVersion", icon: "construct-outline", tint: "#FBE9B8" },
  { key: "whoSees", icon: "eye-outline", tint: "#E4E0F7" },
  { key: "notTherapy", icon: "heart-outline", tint: "#FBDDD0" },
  { key: "feedback", icon: "chatbubble-outline", tint: "#D9EDD0" },
] as const;

const dial = (url: string) => Linking.openURL(url).catch(() => {});

/**
 * Shown once per install on a beta build, before anything else: what a test version means,
 * who can see what testers enter, and the real crisis numbers.
 */
export function BetaNotice() {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isBetaBuild()) return;
    SecureStore.getItemAsync(BETA_NOTICE_KEY)
      .then((seen) => setVisible(!seen))
      .catch(() => setVisible(true));
  }, []);

  const acknowledge = () => {
    setVisible(false);
    SecureStore.setItemAsync(BETA_NOTICE_KEY, String(Date.now())).catch(() => {});
  };

  if (!visible) return null;

  return (
    <PopupModal visible onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.hero}>
              <Buddy kind="sun" size={92} />
              <BetaBadge />
              <Text style={styles.title} accessibilityRole="header">
                {t("beta.notice.title")}
              </Text>
            </View>

            {POINTS.map((p) => (
              <View key={p.key} style={styles.point}>
                <View style={[styles.pointIcon, { backgroundColor: p.tint }]}>
                  <Ionicons name={p.icon} size={18} color="#33302D" />
                </View>
                <Text style={styles.pointText}>{t(`beta.notice.${p.key}`)}</Text>
              </View>
            ))}

            <View style={styles.crisis}>
              <Text style={styles.crisisTitle}>{t("beta.notice.crisisTitle")}</Text>
              <View style={styles.calls}>
                <Pressable
                  onPress={() => dial(HELPLINE_DIAL_URL)}
                  accessibilityRole="button"
                  accessibilityLabel={`${CRISIS_RESOURCES.helplineName} ${CRISIS_RESOURCES.helplineNumber}`}
                  style={styles.call}
                >
                  <Ionicons name="call" size={16} color="#B91C1C" />
                  <Text style={styles.callNumber}>{CRISIS_RESOURCES.helplineNumber}</Text>
                </Pressable>
                <Pressable
                  onPress={() => dial(EMERGENCY_DIAL_URL)}
                  accessibilityRole="button"
                  accessibilityLabel={`${CRISIS_RESOURCES.emergencyNumber} ${t("beta.notice.emergencyNote")}`}
                  style={styles.call}
                >
                  <Ionicons name="call" size={16} color="#B91C1C" />
                  <Text style={styles.callNumber}>{CRISIS_RESOURCES.emergencyNumber}</Text>
                </Pressable>
              </View>
              <Text style={styles.crisisNote}>
                {CRISIS_RESOURCES.helplineName} ({CRISIS_RESOURCES.helplineTollFree}), {t("beta.notice.helplineNote")}.{" "}
                {CRISIS_RESOURCES.emergencyNumber}: {t("beta.notice.emergencyNote")}.
              </Text>
            </View>
          </ScrollView>

          <Pressable onPress={acknowledge} accessibilityRole="button" style={styles.button}>
            <Text style={styles.buttonText}>{t("beta.notice.accept")}</Text>
          </Pressable>
        </View>
      </View>
    </PopupModal>
  );
}

/** Small "BETA" pill for headers. Renders nothing on a release build. */
export function BetaBadge() {
  if (!isBetaBuild()) return null;
  return (
    <View style={styles.badge} accessibilityLabel="Beta test version">
      <Text style={styles.badgeText}>Beta</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: 18 },
  card: { backgroundColor: "#FDFBF6", borderRadius: 30, padding: 20, maxHeight: "92%", gap: 14 },
  content: { gap: 14 },
  hero: { alignItems: "center", gap: 6 },
  badge: { backgroundColor: "#FBE9B8", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { color: "#7A5200", fontFamily: Theme.fontFamily.bold, fontSize: 12 },
  title: { fontFamily: Theme.fontFamily.bold, fontSize: 22, color: "#33302D", textAlign: "center" },
  point: { flexDirection: "row", alignItems: "center", gap: 12 },
  pointIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  pointText: { flex: 1, fontFamily: Theme.fontFamily.medium, fontSize: 13, lineHeight: 18, color: "#55504B" },
  crisis: { backgroundColor: "#FDECE8", borderRadius: 22, padding: 14, gap: 10 },
  crisisTitle: { fontFamily: Theme.fontFamily.bold, fontSize: 14, color: "#991B1B", textAlign: "center" },
  calls: { flexDirection: "row", gap: 10 },
  call: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#FFFFFF", borderRadius: 999 },
  callNumber: { fontFamily: Theme.fontFamily.bold, fontSize: 18, color: "#991B1B" },
  crisisNote: { fontFamily: Theme.fontFamily.medium, fontSize: 12, lineHeight: 17, color: "#7F1D1D", textAlign: "center" },
  button: { backgroundColor: "#33302D", borderRadius: 999, paddingVertical: 16, alignItems: "center" },
  buttonText: { color: "#FFFFFF", fontFamily: Theme.fontFamily.bold, fontSize: 16 },
});
