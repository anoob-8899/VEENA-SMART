import {
  Bell,
  CalendarCheck,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  MapPin,
  User,
  UserCheck,
} from "lucide-react";
import { requirePageRole } from "@/lib/page-auth";
import { PortalShell, type NavItem } from "@/components/layout/PortalShell";

const STUDENT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/student", icon: <LayoutDashboard className="h-4 w-4" /> },
  { label: "Attendance", href: "/student/attendance", icon: <ClipboardCheck className="h-4 w-4" /> },
  { label: "Sessions", href: "/student/bookings", icon: <CalendarCheck className="h-4 w-4" /> },
  { label: "Track Vehicle", href: "/student/tracking", icon: <MapPin className="h-4 w-4" /> },
  { label: "My Instructor", href: "/student/instructor", icon: <UserCheck className="h-4 w-4" /> },
  { label: "Payments", href: "/student/payments", icon: <CreditCard className="h-4 w-4" /> },
  { label: "My Profile", href: "/student/profile", icon: <User className="h-4 w-4" /> },
  { label: "Notifications", href: "/student/notifications", icon: <Bell className="h-4 w-4" /> },
];

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await requirePageRole("STUDENT");

  return (
    <PortalShell
      roleLabel="Student"
      userName={session.fullName}
      navItems={STUDENT_NAV}
      notificationsHref="/student/notifications"
      mustChangePassword={session.mustChangePassword}
      changePasswordHref="/student/profile#security"
    >
      {children}
    </PortalShell>
  );
}
