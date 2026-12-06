import { redirect } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  User,
  Users,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const INSTRUCTOR_NAV: NavItem[] = [
  { label: "Dashboard", href: "/instructor", icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: "My Students", href: "/instructor/students", icon: <Users className="h-4 w-4" /> },
  { label: "My Schedule", href: "/instructor/schedule", icon: <CalendarDays className="h-4 w-4" /> },
  { label: "Attendance", href: "/instructor/attendance", icon: <ClipboardCheck className="h-4 w-4" /> },
  { label: "My Profile", href: "/instructor/profile", icon: <User className="h-4 w-4" /> },
  { label: "Notifications", href: "/instructor/notifications", icon: <Bell className="h-4 w-4" /> },
];

export default async function InstructorLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "ADMIN") redirect("/admin");
  if (session.role === "STUDENT") redirect("/student");

  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { isActive: true, role: true, fullName: true },
  });
  if (!dbUser || !dbUser.isActive || dbUser.role !== "INSTRUCTOR") {
    redirect("/login");
  }

  return (
    <PortalShell
      roleLabel="Instructor"
      userName={dbUser.fullName}
      navItems={INSTRUCTOR_NAV}
      notificationsHref="/instructor/notifications"
    >
      {children}
    </PortalShell>
  );
}
