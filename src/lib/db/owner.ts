import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export const OWNER_COOKIE = "atoms_workspace_owner";
const ONE_YEAR = 60 * 60 * 24 * 365;

export async function readOwnerId(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(OWNER_COOKIE)?.value;
  if (value && /^[a-zA-Z0-9_-]{20,80}$/.test(value)) return value;
  return null;
}

export async function getOrCreateOwner(): Promise<{ ownerId: string; isNew: boolean }> {
  const existing = await readOwnerId();
  if (existing) return { ownerId: existing, isNew: false };
  const ownerId = `ws_${randomBytes(18).toString("base64url")}`;
  const jar = await cookies();
  jar.set(OWNER_COOKIE, ownerId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR,
  });
  return { ownerId, isNew: true };
}
