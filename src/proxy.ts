import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  COOKIE_NAME,
  ROLE_HOME,
  getCookieSecurityOptions,
  verifySessionToken,
} from "@/lib/session-token";

function clearCookieOnResponse(response: NextResponse): NextResponse {
  response.cookies.set(COOKIE_NAME, "", {
    ...getCookieSecurityOptions(),
    maxAge: 0,
  });
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Public registration is permanently disabled; redirect to login
  if (pathname === "/register" || pathname.startsWith("/register/")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === "/login") {
    if (searchParams.has("expired")) {
      const response = NextResponse.next();
      return token ? clearCookieOnResponse(response) : response;
    }
    if (token && !session) {
      return clearCookieOnResponse(NextResponse.next());
    }
    // Note: Login page Server Component performs authoritative DB session check
    // and redirects active authenticated users to their role dashboard.
    return NextResponse.next();
  }

  const isAdminRoute = pathname.startsWith("/admin");
  const isInstructorRoute = pathname.startsWith("/instructor");
  const isStudentRoute = pathname.startsWith("/student");

  if (isAdminRoute || isInstructorRoute || isStudentRoute) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      if (token) {
        loginUrl.searchParams.set("expired", "1");
      }
      const res = NextResponse.redirect(loginUrl);
      return token ? clearCookieOnResponse(res) : res;
    }

    if (isAdminRoute && session.role !== "ADMIN") {
      return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
    }
    if (isInstructorRoute && session.role !== "INSTRUCTOR") {
      return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
    }
    if (isStudentRoute && session.role !== "STUDENT") {
      return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/instructor/:path*", "/student/:path*", "/login", "/register", "/register/:path*"],
};
