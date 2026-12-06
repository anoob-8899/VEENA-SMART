import { redirect } from "next/navigation";
import {
  CalendarCheck,
  Car,
  ClipboardCheck,
  CreditCard,
  FileBarChart2,
  LayoutDashboard,
  MessageSquareHeart,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: "Students", href: "/admin/students", icon: <Users className="h-4 w-4" /> },
  { label: "Instructors", href: "/admin/instructors", icon: <UserCheck className="h-4 w-4" /> },
  { label: "Vehicles", href: "/admin/vehicles", icon: <Car className="h-4 w-4" /> },
  { label: "Sessions & Queue", href: "/admin/bookings", icon: <CalendarCheck className="h-4 w-4" /> },
  { label: "Attendance", href: "/admin/attendance", icon: <ClipboardCheck className="h-4 w-4" /> },
  { label: "Payments", href: "/admin/payments", icon: <CreditCard className="h-4 w-4" /> },
  { label: "Reviews", href: "/admin/reviews", icon: <MessageSquareHeart className="h-4 w-4" /> },
  { label: "Reports & Logs", href: "/admin/reports", icon: <FileBarChart2 className="h-4 w-4" /> },
  { label: "Settings", href: "/admin/settings", icon: <Settings className="h-4 w-4" /> },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "INSTRUCTOR") redirect("/instructor");
  if (session.role === "STUDENT") redirect("/student");

  const dbUser = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { isActive: true, role: true, fullName: true },
  });
  if (!dbUser || !dbUser.isActive || dbUser.role !== "ADMIN") {
    redirect("/login");
  }

  return (
    <PortalShell
      roleLabel="Admin"
      userName={dbUser.fullName}
      navItems={ADMIN_NAV}
      notificationsHref="/admin/notifications"
    >
      {children}
    </PortalShell>
  );
}
