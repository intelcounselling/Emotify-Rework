/**
 * Binary avatar delivery for Convex HTTP router.
 * Provides the JPEG bytes of the buddy notification pictures.
 */
import { AVATAR_PICTURES } from "./avatarAssets";

export function decodeBase64(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return Uint8Array.from(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** `name` is "<character>-<scene>", e.g. "girl-wake". */
export function getAvatarBytes(name: string): Uint8Array | null {
  return Object.hasOwn(AVATAR_PICTURES, name) ? decodeBase64(AVATAR_PICTURES[name]) : null;
}
