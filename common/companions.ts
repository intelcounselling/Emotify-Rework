/**
 * The companions a student can pick, as stored in users.mitraPreferences.avatarGender.
 * The first two keep their old stored values so existing accounts don't change.
 */
export const COMPANIONS = [
  { id: "female", buddy: "sun", label: "profile.avatarGirl", tint: "#FDE8DC" },
  { id: "male", buddy: "sprout", label: "profile.avatarBoy", tint: "#FBF0D6" },
  { id: "cloud", buddy: "cloud", label: "profile.avatarCloud", tint: "#E3F0FA" },
  { id: "moon", buddy: "moon", label: "profile.avatarMoon", tint: "#ECEAF8" },
  { id: "star", buddy: "star", label: "profile.avatarStar", tint: "#FBE6EC" },
  { id: "mug", buddy: "mug", label: "profile.avatarMug", tint: "#E4F2E0" },
] as const;

export type CompanionId = (typeof COMPANIONS)[number]["id"];

/** The companion for any stored or passed value; "boy" and "girl" are the older spellings. */
export function findCompanion(value: string | null | undefined) {
  const v = (value || "").toLowerCase().trim();
  const id = v === "boy" ? "male" : v;
  return COMPANIONS.find((c) => c.id === id) ?? COMPANIONS[0];
}
