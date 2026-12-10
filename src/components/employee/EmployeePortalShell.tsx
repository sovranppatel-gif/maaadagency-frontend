"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  ClipboardList,
  CalendarClock,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { getUnreadCount } from "@/lib/api/notifications";
import { ThemeToggle } from "@/components/master-admin/ThemeToggle";
import { ToastProvider } from "@/components/master-admin/ui/ToastProvider";
import { useEscape } from "@/lib/hooks";
import { LiveSyncConnector, useLiveSync } from "@/lib/live-sync";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

type EmployeeNavGroup = "Overview" | "Lead Management" | "Work Management" | "Communication" | "Workspace";

interface EmployeeNavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  group: EmployeeNavGroup;
}

const navGroups: EmployeeNavGroup[] = ["Overview", "Lead Management", "Work Management", "Communication", "Workspace"];

const navigation: EmployeeNavItem[] = [
  { label: "Dashboard", href: "/employee/dashboard", icon: LayoutDashboard, group: "Overview" },
  { label: "Add New Lead", href: "/employee/leads/new", icon: PlusCircle, group: "Lead Management" },
  { label: "My Leads", href: "/employee/leads", icon: Users, group: "Lead Management" },
  { label: "My Follow-ups", href: "/employee/follow-ups", icon: CalendarClock, group: "Lead Management" },
  { label: "Customer Visits", href: "/employee/visits", icon: MapPin, group: "Lead Management" },
  { label: "My Quotations", href: "/employee/quotations", icon: FileText, group: "Lead Management" },
  { label:"My Feedback & Complaints",href:"/employee/feedback",icon:MessageSquare,group:"Work Management" },
  { label:"My Deliveries",href:"/employee/deliveries",icon:ClipboardList,group:"Work Management" },
  { label: "My Tasks / Work Orders", href: "/employee/tasks", icon: ClipboardList, group: "Work Management" },
  { label: "Team Chat", href: "/employee/chat", icon: MessageSquare, group: "Communication" },
  { label: "Emails & Payments", href: "/employee/communications", icon: Mail, group: "Communication" },
  { label: "Notifications", href: "/employee/notifications", icon: Bell, group: "Workspace" },
  { label: "My Profile", href: "/employee/profile", icon: UserRound, group: "Workspace" },
];

function isActivePath(pathname: string, href: string) {
  if (href === "/employee/dashboard") return pathname === href;
  if (href === "/employee/leads/new") return pathname === href;
  if (href === "/employee/leads") {
    return pathname === href || (pathname.startsWith("/employee/leads/") && pathname !== "/employee/leads/new");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getEmployeePageMeta(pathname: string): { eyebrow: string; title: string } {
  if (pathname === "/employee/dashboard") return { eyebrow: "Overview", title: "Dashboard" };
  if (pathname === "/employee/leads/new") return { eyebrow: "Lead Management", title: "Add New Lead" };
  if (pathname.startsWith("/employee/leads/")) return { eyebrow: "Lead Management", title: "Lead Details" };
  if (pathname.startsWith("/employee/tasks/")) return { eyebrow: "Work Management", title: "Task Details" };
  if (pathname === "/employee/quotations/new") return { eyebrow: "Lead Management", title: "New Quotation" };
  if (pathname.startsWith("/employee/quotations/")) return { eyebrow: "Lead Management", title: "Quotation Details" };
  const match = navigation.find((item) => isActivePath(pathname, item.href));
  return match ? { eyebrow: match.group, title: match.label } : { eyebrow: "Employee Portal", title: "Workspace" };
}

function UnreadBadge({ count }: { count: number | null }) {
  if (count === null || count === 0) return null;
  return (
    <span className="ml-auto min-w-5 rounded-full bg-accent px-1.5 py-0.5 text-center font-num text-[10px] font-bold leading-none text-accent-fg tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function EmployeePortalShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [notificationError, setNotificationError] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);

  useEscape(mobileOpen, () => setMobileOpen(false));
  useEscape(profileOpen, () => setProfileOpen(false));

  useEffect(() => {
    let active = true;
    async function refreshUnread() {
      try {
        const count = await getUnreadCount();
        if (!active) return;
        setUnreadCount(count);
        setNotificationError("");
      } catch (error) {
        if (!active) return;
        setUnreadCount(null);
        setNotificationError(error instanceof Error ? error.message : "Could not load notifications.");
      }
    }

    void refreshUnread();
    const interval = window.setInterval(() => void refreshUnread(), 30_000);
    window.addEventListener("employee-notifications-updated", refreshUnread);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("employee-notifications-updated", refreshUnread);
    };
  }, []);

  useLiveSync(["notifications", "leads", "works", "quotations", "deliveries", "feedback", "complaints", "payments"], () => {
    getUnreadCount()
      .then((count) => {
        setUnreadCount(count);
        setNotificationError("");
      })
      .catch(() => {});
  });

  useEffect(() => {
    if (!profileOpen) return;
    function onDown(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [profileOpen]);

  async function handleLogout() {
    await logout();
    router.replace("/employee/login");
  }

  const initials =
    user?.name
      ?.split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "E";

  const pageMeta = getEmployeePageMeta(pathname);

  return (
    <ToastProvider>
      <LiveSyncConnector portal="employee" />
      <div className="min-h-screen bg-bg font-ui text-sm text-fg">
        <a
          href="#employee-main"
          className="fixed left-3 top-3 z-[200] -translate-y-20 rounded-control bg-accent px-3 py-2 text-13 font-medium text-accent-fg transition-transform focus-visible:translate-y-0"
        >
          Skip to content
        </a>

        {mobileOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 z-30 bg-overlay backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          aria-label="Employee workspace navigation"
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-[var(--sidebar-expanded)] flex-col border-r border-border bg-surface text-fg transition-transform duration-200 ease-out lg:translate-x-0",
            mobileOpen ? "translate-x-0 shadow-float" : "-translate-x-full"
          )}
        >
          <div className="flex h-(--topbar-h) shrink-0 items-center gap-2.5 border-b border-border px-4">
            <Link
              href="/employee/dashboard"
              onClick={() => {
                setMobileOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Maa Ad Agency Employee Workspace home"
              className="flex min-w-0 items-center gap-2.5 rounded-control"
            >
              <Image
                src="/images/logo.png"
                alt="Maa Ad Agency"
                width={900}
                height={424}
                priority
                className="h-9 w-auto shrink-0 object-contain"
              />
              <span className="min-w-0 border-l border-border pl-2.5 text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-muted">
                Employee
                <span className="block">Portal</span>
              </span>
            </Link>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="ml-auto flex h-9 w-9 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mx-3 mt-3 rounded-card border border-border bg-surface-2/70 px-3 py-2.5">
            <p className="label-caps text-[10px]">Signed in as</p>
            <p className="mt-0.5 truncate text-13 font-semibold text-fg">{user?.name ?? "Employee"}</p>
            <p className="truncate text-2xs text-muted">{user?.email}</p>
          </div>

          <nav aria-label="Employee navigation" className="flex-1 overflow-y-auto py-3">
            {navGroups.map((group, index) => {
              const items = navigation.filter((item) => item.group === group);
              return (
                <section key={group} aria-label={group} className={cn("px-3", index > 0 && "mt-4")}>
                  <h2 className="label-caps mb-1 px-3">{group}</h2>
                  <ul className="flex flex-col gap-0.5">
                    {items.map(({ label, href, icon: Icon }) => {
                      const active = isActivePath(pathname, href);
                      return (
                        <li key={href}>
                          <Link
                            href={href}
                            onClick={() => {
                              setMobileOpen(false);
                              setProfileOpen(false);
                            }}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "group relative flex h-10 items-center gap-3 rounded-control px-3 text-13 font-medium transition-colors duration-150 ease-out",
                              active ? "bg-accent-soft text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
                            )}
                          >
                            {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" aria-hidden />}
                            <Icon
                              className={cn("h-[18px] w-[18px] shrink-0", active ? "text-accent" : "text-muted group-hover:text-fg")}
                              strokeWidth={1.75}
                              aria-hidden
                            />
                            <span className="truncate">{label}</span>
                            {href === "/employee/notifications" && <UnreadBadge count={unreadCount} />}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </nav>

          <div className="shrink-0 border-t border-border p-3">
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-10 w-full items-center gap-3 rounded-control px-3 text-13 font-medium text-muted transition-colors hover:bg-danger-soft hover:text-danger"
            >
              <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
              <span>Log out</span>
            </button>
          </div>
        </aside>

        <div className="flex min-h-screen flex-col lg:pl-[var(--sidebar-expanded)]">
          <header className="sticky top-0 z-20 flex h-(--topbar-h) items-center gap-2 border-b border-border bg-surface/85 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-surface/75 sm:gap-3 sm:px-6 lg:px-8">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>

            <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-fg sm:hidden">{pageMeta.title}</p>
              <ol className="hidden min-w-0 items-center gap-1.5 text-13 sm:flex">
                <li>
                  <Link href="/employee/dashboard" className="rounded-control text-muted transition-colors hover:text-fg">
                    Employee
                  </Link>
                </li>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden />
                <li>
                  <span aria-current="page" className="font-medium text-fg">
                    {pageMeta.title}
                  </span>
                </li>
              </ol>
            </nav>

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <ThemeToggle />

              <Link
                href="/employee/notifications"
                aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
                title={notificationError || "Notifications"}
                onClick={() => {
                  setMobileOpen(false);
                  setProfileOpen(false);
                }}
                className="relative flex h-10 w-10 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <Bell className="h-[18px] w-[18px]" aria-hidden />
                {unreadCount !== null && unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-num text-[10px] font-semibold leading-none text-accent-fg tabular-nums">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>

              <div className="ml-1 hidden h-6 w-px bg-border sm:block" aria-hidden />

              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-expanded={profileOpen}
                  aria-label="Open profile menu"
                  className="flex h-10 items-center gap-2 rounded-control px-1.5 transition-colors hover:bg-surface-2 sm:pr-2.5"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-control bg-accent-soft text-xs font-bold text-accent">
                    {initials}
                  </span>
                  <span className="hidden max-w-32 truncate text-13 font-medium text-fg sm:block">
                    {user?.name ?? "Employee"}
                  </span>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-card border border-border bg-surface p-1.5 shadow-float">
                    <Link
                      href="/employee/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 rounded-control px-3 py-2 text-13 font-medium text-fg transition-colors hover:bg-surface-2"
                    >
                      <BriefcaseBusiness className="h-4 w-4 text-muted" aria-hidden />
                      My Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-13 font-medium text-fg transition-colors hover:bg-surface-2"
                    >
                      {theme === "dark" ? (
                        <Sun className="h-4 w-4 text-warning" aria-hidden />
                      ) : (
                        <Moon className="h-4 w-4 text-muted" aria-hidden />
                      )}
                      {theme === "dark" ? "Light mode" : "Dark mode"}
                    </button>
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-13 font-medium text-danger transition-colors hover:bg-danger-soft"
                    >
                      <LogOut className="h-4 w-4" aria-hidden />
                      Log out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main id="employee-main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
            <div className="mb-6">
              <p className="label-caps">{pageMeta.eyebrow}</p>
              <h1 className="mt-1 text-xl font-semibold leading-7 tracking-[-0.02em] text-fg lg:text-[28px] lg:leading-9">
                {pageMeta.title}
              </h1>
            </div>
            {notificationError && (
              <p role="status" className="mb-4 rounded-card border border-warning/30 bg-warning-soft px-3.5 py-2 text-xs text-warning">
                Notification count unavailable: {notificationError}
              </p>
            )}
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
