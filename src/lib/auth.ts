/**
 * Authentication helpers: password hashing, session management.
 * Uses bcryptjs for passwords and iron-session for encrypted cookies.
 */

import bcrypt from "bcryptjs";
import { getIronSession, IronSession, SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

// ─── Session ──────────────────────────────────────────────────────────────────

export interface SessionData {
  userId?: string;
  userName?: string;
  userEmail?: string;
}

export const sessionOptions: SessionOptions = {
  password: process.env.SESSION_SECRET ?? "change-me-to-a-long-random-string-32ch",
  cookieName: "ct_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  },
};

/** Get the session from the Next.js cookies store (server components / actions). */
export async function getSession(): Promise<IronSession<SessionData>> {
  const cookieStore = cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}

/** Get the current logged-in user from the session, or null. */
export async function getCurrentUser(): Promise<SessionData | null> {
  const session = await getSession();
  if (!session.userId) return null;
  return { userId: session.userId, userName: session.userName, userEmail: session.userEmail };
}

/** Create a session for a given user (call after successful login). */
export async function createSession(user: { id: string; name: string; email: string }): Promise<void> {
  const session = await getSession();
  session.userId = user.id;
  session.userName = user.name;
  session.userEmail = user.email;
  await session.save();
}

/** Destroy the current session (logout). */
export async function destroySession(): Promise<void> {
  const session = await getSession();
  session.destroy();
}

// ─── Middleware session (uses Request/Response, not cookies()) ─────────────────

export async function getSessionFromRequest(req: NextRequest): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(req, NextResponse.next(), sessionOptions);
}

// ─── Password ─────────────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
