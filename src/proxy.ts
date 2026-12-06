import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth";

const ROLE_HOME: Record<"ADMIN" | "INSTRUCTOR" | "STUDENT", string> = {
  ADMIN: "/admin",
  INSTRUCTOR: "/instructor",
  STUDENT: "/student",
};

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("veena_session")?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isAdminRoute = pathname.startsWith("/admin");
  const isInstructorRoute = pathname.startsWith("/instructor");
  const isStudentRoute = pathname.startsWith("/student");

  if (isAuthPage) {
    if (session) {
      return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
    }
    return NextResponse.next();
  }

  if (isAdminRoute || isInstructorRoute || isStudentRoute) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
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
  matcher: ["/admin/:path*", "/instructor/:path*", "/student/:path*", "/login", "/register"],
};
