import {
  Bell,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  User,
  Users,
} from "lucide-react";
import { requirePageRole } from "@/lib/page-auth";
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
  const session = await requirePageRole("INSTRUCTOR");

  return (
    <PortalShell
      roleLabel="Instructor"
      userName={session.fullName}
      navItems={INSTRUCTOR_NAV}
      notificationsHref="/instructor/notifications"
      mustChangePassword={session.mustChangePassword}
      changePasswordHref="/instructor/profile#security"
    >
      {children}
    </PortalShell>
  );
}
