import crypto from "crypto";
import { cookies, headers } from "next/headers";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import {
  COOKIE_NAME,
  ROLE_HOME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getCookieSecurityOptions,
  verifySessionToken,
  type AppRole,
  type SessionPayload,
} from "./session-token";

export {
  COOKIE_NAME,
  ROLE_HOME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getCookieSecurityOptions,
  verifySessionToken,
  type AppRole,
  type SessionPayload,
};

export const ALLOWED_STUDENT_LOGIN_STATUSES: ReadonlySet<string> = new Set([
  "APPROVED",
  "ACTIVE",
  "COMPLETED",
]);

// Pre-computed bcrypt hash used to equalize response timing when a User ID does not exist.
const DUMMY_PASSWORD_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7e9J8uI4kP4g8N1Q8fW4mX2uP6nS1G2";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export interface VerifiedSession extends SessionPayload {
  phone: string;
  mustChangePassword: boolean;
  avatarUrl: string | null;
  studentProfile: {
    id: string;
    studentCode: string;
    status: string;
    courseId: string | null;
    assignedInstructorId: string | null;
    assignedInstructor: {
      id: string;
      instructorCode: string;
      user: { fullName: string };
    } | null;
  } | null;
  instructorProfile: {
    id: string;
    instructorCode: string;
    isActive: boolean;
    isAvailable: boolean;
    canEditProfile: boolean;
  } | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
}

export function generateTemporaryPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%!";
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];
  for (let i = chars.length; i < Math.max(8, length); i++) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (password.length > 100) {
    return "Password must be 100 characters or fewer.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    ...getCookieSecurityOptions(),
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    ...getCookieSecurityOptions(),
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function createUserSessionAndCookie(params: {
  userId: string;
  tokenVersion: number;
  email: string;
  fullName: string;
  role: Role;
  userCode?: string | null;
  studentStatus?: string;
}): Promise<string> {
  const { prisma } = await import("./prisma");
  const reqHeaders = await headers();
  const userAgent = reqHeaders.get("user-agent")?.slice(0, 250) ?? null;
  const forwardedFor = reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const [dbSession] = await Promise.all([
    prisma.userSession.create({
      data: {
        userId: params.userId,
        expiresAt,
        userAgent,
        ipAddress: forwardedFor,
      },
      select: { id: true },
    }),
    prisma.user.update({
      where: { id: params.userId },
      data: { lastLoginAt: new Date() },
    }),
  ]);

  await setSessionCookie({
    userId: params.userId,
    sessionId: dbSession.id,
    tokenVersion: params.tokenVersion,
    email: params.email,
    fullName: params.fullName,
    role: params.role as AppRole,
    userCode: params.userCode ?? undefined,
    studentStatus: params.studentStatus,
  });

  return dbSession.id;
}

export async function revokeCurrentSession(): Promise<void> {
  const session = await getSession();
  if (session?.sessionId) {
    try {
      const { prisma } = await import("./prisma");
      await prisma.userSession.updateMany({
        where: { id: session.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Cookie will still be cleared even if DB update is unavailable.
    }
  }
  await clearSessionCookie();
}

export async function invalidateAllUserSessions(userId: string): Promise<number> {
  const { prisma } = await import("./prisma");
  const updated = await prisma.$transaction(async (tx) => {
    await tx.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return tx.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
  });
  return updated.tokenVersion;
}

export async function getVerifiedSession(options?: {
  includeAvatar?: boolean;
  includeAssignedInstructor?: boolean;
}): Promise<{
  session: VerifiedSession | null;
  hasCookie: boolean;
}> {
  const includeAvatar = options?.includeAvatar ?? false;
  const includeAssignedInstructor = options?.includeAssignedInstructor ?? false;
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return { session: null, hasCookie: false };
  }

  const parsed = await verifySessionToken(token);
  if (!parsed) {
    return { session: null, hasCookie: true };
  }

  const { prisma, withDbRetry } = await import("./prisma");
  const dbSession = await withDbRetry(
    () =>
      prisma.userSession.findUnique({
        where: { id: parsed.sessionId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              userCode: true,
              fullName: true,
              phone: true,
              role: true,
              ...(includeAvatar ? { avatarUrl: true } : {}),
              isActive: true,
              tokenVersion: true,
              mustChangePassword: true,
              studentProfile:
                parsed.role === "STUDENT"
                  ? {
                      select: {
                        id: true,
                        studentCode: true,
                        status: true,
                        courseId: true,
                        assignedInstructorId: true,
                        ...(includeAssignedInstructor
                          ? {
                              assignedInstructor: {
                                select: {
                                  id: true,
                                  instructorCode: true,
                                  user: { select: { fullName: true } },
                                },
                              },
                            }
                          : {}),
                      },
                    }
                  : false,
              instructorProfile:
                parsed.role === "INSTRUCTOR"
                  ? {
                      select: {
                        id: true,
                        instructorCode: true,
                        isActive: true,
                        isAvailable: true,
                        canEditProfile: true,
                      },
                    }
                  : false,
            },
          },
        },
      }),
    { maxRetries: 1, baseDelayMs: 120, label: "getVerifiedSession" }
  );

  if (!dbSession || dbSession.userId !== parsed.userId) {
    return { session: null, hasCookie: true };
  }
  if (dbSession.revokedAt !== null || dbSession.expiresAt <= new Date()) {
    return { session: null, hasCookie: true };
  }

  const user = dbSession.user;
  if (!user || !user.isActive || user.tokenVersion !== parsed.tokenVersion) {
    return { session: null, hasCookie: true };
  }

  if (user.role === "STUDENT") {
    if (!user.studentProfile || !ALLOWED_STUDENT_LOGIN_STATUSES.has(user.studentProfile.status)) {
      return { session: null, hasCookie: true };
    }
  } else if (user.role === "INSTRUCTOR") {
    if (!user.instructorProfile || !user.instructorProfile.isActive) {
      return { session: null, hasCookie: true };
    }
  }

  return {
    hasCookie: true,
    session: {
      userId: user.id,
      sessionId: dbSession.id,
      tokenVersion: user.tokenVersion,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role as AppRole,
      userCode: user.userCode ?? undefined,
      mustChangePassword: user.mustChangePassword,
      avatarUrl: ("avatarUrl" in user ? (user.avatarUrl as string | null) : null) ?? null,
      studentStatus: user.studentProfile?.status,
      studentProfile: user.studentProfile
        ? {
            ...user.studentProfile,
            assignedInstructor:
              "assignedInstructor" in user.studentProfile
                ? (user.studentProfile.assignedInstructor as VerifiedSession["studentProfile"] extends infer T
                    ? T extends { assignedInstructor: infer A }
                      ? A
                      : null
                    : null)
                : null,
          }
        : null,
      instructorProfile: user.instructorProfile ?? null,
    },
  };
}

export async function requireRole(allowedRoles: Role[]): Promise<VerifiedSession> {
  const { session } = await getVerifiedSession();
  if (!session) {
    throw new AuthError("Authentication required or session expired.", 401);
  }
  if (!allowedRoles.includes(session.role as Role)) {
    throw new AuthError("Insufficient permissions for this resource.", 403);
  }
  return session;
}
