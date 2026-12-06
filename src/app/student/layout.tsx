import { redirect } from "next/navigation";
import {
  Bell,
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  MapPin,
  User,
  UserCheck,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const STUDENT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/student", icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: "Sessions", href: "/student/bookings", icon: <CalendarCheck className="h-4 w-4" /> },
  { label: "Track Vehicle", href: "/student/tracking", icon: <MapPin className="h-4 w-4" /> },
  { label: "My Instructor", href: "/student/instructor", icon: <UserCheck className="h-4 w-4" /> },
  { label: "Payments", href: "/student/payments", icon: <CreditCard className="h-4 w-4" /> },
  { label: "My Profile", href: "/student/profile", icon: <User className="h-4 w-4" /> },
  { label: "Notifications", href: "/student/notifications", icon: <Bell className="h-4 w-4" /> },
];

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "ADMIN") redirect("/admin");
  if (session.role === "INSTRUCTOR") redirect("/instructor");

  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { isActive: true, role: true, fullName: true },
  });
  if (!dbUser || !dbUser.isActive || dbUser.role !== "STUDENT") {
    redirect("/login");
  }

  return (
    <PortalShell
      roleLabel="Student"
      userName={dbUser.fullName}
      navItems={STUDENT_NAV}
      notificationsHref="/student/notifications"
    >
      {children}
    </PortalShell>
  );
}
