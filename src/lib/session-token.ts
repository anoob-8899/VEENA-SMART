import { SignJWT, jwtVerify } from "jose";

export const COOKIE_NAME = "veena_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export type AppRole = "ADMIN" | "INSTRUCTOR" | "STUDENT";

export const ROLE_HOME: Record<AppRole, string> = {
  ADMIN: "/admin",
  INSTRUCTOR: "/instructor",
  STUDENT: "/student",
};

export function getCookieSecurityOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

const VALID_ROLES = new Set<AppRole>(["ADMIN", "INSTRUCTOR", "STUDENT"]);

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be set (min 16 chars) in production.");
    }
    return new TextEncoder().encode("veena-dev-only-secret-change-in-production");
  }
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  sessionId: string;
  tokenVersion: number;
  email: string;
  fullName: string;
  role: AppRole;
  userCode?: string;
  studentStatus?: string;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    const role = String(payload.role ?? "") as AppRole;
    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.sessionId !== "string" ||
      !payload.sessionId ||
      typeof payload.tokenVersion !== "number" ||
      !VALID_ROLES.has(role)
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      sessionId: payload.sessionId,
      tokenVersion: payload.tokenVersion,
      email: String(payload.email ?? ""),
      fullName: String(payload.fullName ?? ""),
      role,
      userCode: typeof payload.userCode === "string" ? payload.userCode : undefined,
      studentStatus: typeof payload.studentStatus === "string" ? payload.studentStatus : undefined,
    };
  } catch {
    return null;
  }
}
