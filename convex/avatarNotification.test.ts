/// <reference types="vite/client" />
import { afterEach, describe, expect, test, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import {
  resolveAvatarCharacterId,
  resolveUserAvatarCharacter,
  getNotificationAvatarUrl,
} from "../common/avatarNotification";
import { getAvatarBytes } from "./avatarMedia";
import { PUSH_COPY } from "./notify";
import { validatePrivacySafePushContent } from "./pushNotifications";
import type { ExpoPushMessage } from "./pushNotifications";
import { createNotification } from "./notify";

const modules = import.meta.glob("./**/*.ts");

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete process.env.EXPO_PUSH_LIVE;
});

describe("Phase 1 & 2: Avatar Notification Resolution & Fallback", () => {
  test("AVATAR-NOTIF-01: Boy avatar resolves from stored preferences (male or boy)", () => {
    expect(resolveAvatarCharacterId("male")).toBe("boy");
    expect(resolveAvatarCharacterId("boy")).toBe("boy");
    expect(resolveAvatarCharacterId(" MALE ")).toBe("boy");
    expect(resolveAvatarCharacterId("Boy")).toBe("boy");

    const userWithMale = {
      role: "student",
      mitraPreferences: { name: "Emoty", avatarGender: "male" },
    };
    expect(resolveUserAvatarCharacter(userWithMale)).toBe("boy");

    const patientWithMale = {
      role: "patient",
      mitraPreferences: { name: "Emoty", avatarGender: "male" },
    };
    expect(resolveUserAvatarCharacter(patientWithMale)).toBe("boy");

    const rolelessWithMale = {
      mitraPreferences: { name: "Emoty", avatarGender: "boy" },
    };
    expect(resolveUserAvatarCharacter(rolelessWithMale)).toBe("boy");
  });

  test("AVATAR-NOTIF-02: Girl avatar resolves from stored preferences (female or girl)", () => {
    expect(resolveAvatarCharacterId("female")).toBe("girl");
    expect(resolveAvatarCharacterId("girl")).toBe("girl");
    expect(resolveAvatarCharacterId(" FEMALE ")).toBe("girl");
    expect(resolveAvatarCharacterId("Girl")).toBe("girl");

    const userWithFemale = {
      role: "student",
      mitraPreferences: { name: "Emoty", avatarGender: "female" },
    };
    expect(resolveUserAvatarCharacter(userWithFemale)).toBe("girl");

    const patientWithFemale = {
      role: "patient",
      mitraPreferences: { name: "Emoty", avatarGender: "female" },
    };
    expect(resolveUserAvatarCharacter(patientWithFemale)).toBe("girl");

    const rolelessWithFemale = {
      mitraPreferences: { name: "Emoty", avatarGender: "girl" },
    };
    expect(resolveUserAvatarCharacter(rolelessWithFemale)).toBe("girl");
  });

  test("AVATAR-NOTIF-03: Missing, null, or unknown preferences safely fall back to null", () => {
    expect(resolveAvatarCharacterId(null)).toBeNull();
    expect(resolveAvatarCharacterId(undefined)).toBeNull();
    expect(resolveAvatarCharacterId("")).toBeNull();
    expect(resolveAvatarCharacterId("unknown_custom")).toBeNull();

    const userWithoutPrefs = { role: "student" };
    expect(resolveUserAvatarCharacter(userWithoutPrefs)).toBeNull();

    const userWithEmptyPrefs = {
      role: "student",
      mitraPreferences: { name: "Emoty", avatarGender: "" },
    };
    expect(resolveUserAvatarCharacter(userWithEmptyPrefs)).toBeNull();
  });

  test("AVATAR-NOTIF-04: Non-student roles (counsellor, admin) receive standard app icon fallback", () => {
    const counsellorUser = {
      role: "counsellor",
      mitraPreferences: { name: "Emoty", avatarGender: "male" },
    };
    expect(resolveUserAvatarCharacter(counsellorUser)).toBeNull();

    const adminUser = {
      role: "admin",
      mitraPreferences: { name: "Emoty", avatarGender: "female" },
    };
    expect(resolveUserAvatarCharacter(adminUser)).toBeNull();
  });

  test("AVATAR-NOTIF-05: Avatar URL generation constructs clean HTTPS URLs without exposing user data", () => {
    const siteUrl = "https://example.convex.site";

    const boyUrl = getNotificationAvatarUrl("boy", siteUrl);
    expect(boyUrl).toBe("https://example.convex.site/api/avatar/boy-post.jpg");
    expect(boyUrl).not.toContain("userId");
    expect(boyUrl).not.toContain("token");

    const girlUrl = getNotificationAvatarUrl("girl", siteUrl);
    expect(girlUrl).toBe("https://example.convex.site/api/avatar/girl-post.jpg");
    expect(girlUrl).not.toContain("userId");
    expect(girlUrl).not.toContain("token");

    // Trailing slash normalization
    expect(getNotificationAvatarUrl("boy", "https://example.convex.site/")).toBe(
      "https://example.convex.site/api/avatar/boy-post.jpg"
    );
  });

  test("AVATAR-NOTIF-06: Missing character or missing siteUrl returns null fallback (never invalid relative path)", () => {
    expect(getNotificationAvatarUrl(null, "https://example.convex.site")).toBeNull();
    expect(getNotificationAvatarUrl("boy", "")).toBeNull();
    expect(getNotificationAvatarUrl("boy", null)).toBeNull();
    expect(getNotificationAvatarUrl("boy", "   ")).toBeNull();
  });
});

describe("Phase 1 & 2: FCM 1MB Limit Compliance & Binary Asset Delivery", () => {
  test("AVATAR-ASSET-01: every buddy and scene is a JPEG under the FCM 1MB limit", () => {
    for (const who of ["boy", "girl"]) {
      for (const scene of ["wake", "water", "boat", "moon", "post"]) {
        const bytes = getAvatarBytes(`${who}-${scene}`)!;
        expect(Array.from(bytes.slice(0, 3))).toEqual([0xff, 0xd8, 0xff]);
        expect(bytes.byteLength).toBeLessThan(1024 * 1024);
      }
    }
  });

  test("AVATAR-ASSET-02: unknown pictures return null", () => {
    expect(getAvatarBytes("robot-wake")).toBeNull();
    expect(getAvatarBytes("toString")).toBeNull();
  });

  test("AVATAR-COPY-01: every push message passes the lock-screen privacy check", () => {
    for (const copy of Object.values(PUSH_COPY)) {
      if (copy) expect(validatePrivacySafePushContent(copy.title, copy.body)).toBe(true);
    }
  });
});

describe("Phase 2: Push Message Payload Construction with Rich Content", () => {
  test("AVATAR-PAYLOAD-01: Rich content image is attached when avatar URL is present", () => {
    const avatarUrl = "https://example.convex.site/api/avatar/boy-post.jpg";
    const message: ExpoPushMessage = {
      to: "ExponentPushToken[mock_token_12345]",
      title: "Emotify",
      body: "Your appointment status has changed.",
      sound: "default",
      channelId: "appointments",
      data: { notificationId: "notif_1" },
      priority: "high",
      ...(avatarUrl ? { richContent: { image: avatarUrl } } : {}),
    };

    expect(message.richContent).toBeDefined();
    expect(message.richContent?.image).toBe("https://example.convex.site/api/avatar/boy-post.jpg");
    expect(message.title).toBe("Emotify");
    expect(message.body).toBe("Your appointment status has changed.");
    // Lock-screen message remains clean and contains no URLs or secrets
    expect(message.body).not.toContain("http");
    expect(message.title).not.toContain("http");
  });

  test("AVATAR-PAYLOAD-02: Rich content is completely omitted when avatar URL is null (clean fallback)", () => {
    const avatarUrl = null;
    const message: ExpoPushMessage = {
      to: "ExponentPushToken[mock_token_12345]",
      title: "Emotify",
      body: "Your appointment status has changed.",
      sound: "default",
      channelId: "appointments",
      data: { notificationId: "notif_1" },
      priority: "high",
      ...(avatarUrl ? { richContent: { image: avatarUrl } } : {}),
    };

    expect(message.richContent).toBeUndefined();
    expect(message.title).toBe("Emotify");
  });
});

describe("Phase 2 & 3: End-to-End Notification Delivery with Brand Icon", () => {
  test("BRAND-NOTIF-01: deliverNotification delivers appointment-status notification with the student's avatar as large icon", async () => {
    vi.useFakeTimers();
    process.env.EXPO_PUSH_LIVE = "stubbed-fetch";
    const sent: any[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: any) => {
      if (url.includes("/api/v2/push/send")) {
        const body = JSON.parse(init.body);
        sent.push(...body);
        return new Response(JSON.stringify({ data: body.map(() => ({ status: "ok", id: "ticket-appt-1" })) }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    const t = convexTest(schema, modules);
    const student = await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", {
        full_name: "Student User",
        role: "patient",
        status: "active",
        created_at: Date.now(),
        mitraPreferences: { name: "Emoty", avatarGender: "male" },
      });
      await ctx.db.insert("pushTokens", {
        userId: u,
        token: "ExponentPushToken[student_token_1]",
        platform: "android",
        updatedAt: Date.now(),
      });
      return u;
    });

    await t.run(async (ctx) => {
      await createNotification(ctx, {
        recipientId: student,
        type: "appointment_confirmed",
        title: "Appointment Update",
        message: "Your appointment has been confirmed.",
      });
    });

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(sent.length).toBe(1);
    // Large icon = the student's companion (boy); the status-bar small icon stays the monochrome logo.
    expect(sent[0].richContent?.image).toMatch(/\/api\/avatar\/boy-post\.jpg$/);
    expect(sent[0].channelId).toBe("appointments");
    expect(sent[0].body).toBe("News about your appointment. Open when ready.");
  });

  test("BRAND-NOTIF-02: deliverNotification delivers general-update notification with the student's avatar as large icon", async () => {
    vi.useFakeTimers();
    process.env.EXPO_PUSH_LIVE = "stubbed-fetch";
    const sent: any[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: any) => {
      if (url.includes("/api/v2/push/send")) {
        const body = JSON.parse(init.body);
        sent.push(...body);
        return new Response(JSON.stringify({ data: body.map(() => ({ status: "ok", id: "ticket-gen-1" })) }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    const t = convexTest(schema, modules);
    const student = await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", {
        full_name: "Student User",
        role: "patient",
        status: "active",
        created_at: Date.now(),
        mitraPreferences: { name: "Emoty", avatarGender: "female" },
      });
      await ctx.db.insert("pushTokens", {
        userId: u,
        token: "ExponentPushToken[student_token_2]",
        platform: "android",
        updatedAt: Date.now(),
      });
      return u;
    });

    await t.run(async (ctx) => {
      await createNotification(ctx, {
        recipientId: student,
        type: "counsellor_assigned",
        title: "General Update",
        message: "A counsellor has been assigned to you.",
      });
    });

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(sent.length).toBe(1);
    expect(sent[0].richContent?.image).toMatch(/\/api\/avatar\/girl-post\.jpg$/);
    expect(sent[0].channelId).toBe("default");
    expect(sent[0].body).toBe("There's an update for you. Open when ready.");
  });

  test("BRAND-NOTIF-03: deliverNotification delivers routine reminder notification with the student's avatar as large icon", async () => {
    vi.useFakeTimers();
    process.env.EXPO_PUSH_LIVE = "stubbed-fetch";
    const sent: any[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: any) => {
      if (url.includes("/api/v2/push/send")) {
        const body = JSON.parse(init.body);
        sent.push(...body);
        return new Response(JSON.stringify({ data: body.map(() => ({ status: "ok", id: "ticket-routine-1" })) }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    const t = convexTest(schema, modules);
    const student = await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", {
        full_name: "Morning Student",
        role: "patient",
        status: "active",
        created_at: Date.now(),
      });
      await ctx.db.insert("pushTokens", {
        userId: u,
        token: "ExponentPushToken[student_routine_token]",
        platform: "android",
        updatedAt: Date.now(),
      });
      return u;
    });

    await t.run(async (ctx) => {
      await createNotification(ctx, {
        recipientId: student,
        type: "routine_morning",
        title: "Morning Routine",
        message: "Time for your morning affirmation.",
      });
    });

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(sent.length).toBe(1);
    // No companion chosen yet: the app's default companion (girl) is used.
    expect(sent[0].richContent?.image).toMatch(/\/api\/avatar\/girl-wake\.jpg$/);
    expect(sent[0].channelId).toBe("reminders");
    expect(sent[0].body).toBe("Morning. What's one thing you want from today?");
  });
});
