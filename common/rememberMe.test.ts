import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const auth = readFileSync(join(__dirname, "..", "utils/auth.tsx"), "utf8");

test("the idle sign-out leaves a remembered sign-in alone", () => {
  expect(auth).toContain("if (tokenRef.current && !rememberRef.current)");
});
