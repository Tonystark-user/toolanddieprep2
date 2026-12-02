// ─────────────────────────────────────────────────────────────────────────────
// NavSidebar  –  responsive collapsible sidebar navigation
// Renders admin links only when useAuth().isAdmin is true.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState }         from "react";
import Link                 from "next/link";
import { usePathname }      from "next/navigation";
import { useAuth }          from "@/contexts/AuthContext";
import toast                from "react-hot-toast";
import {
  LayoutDashboard,
  BookOpen,
  Bookmark,
  MessageSquare,
  Settings2,
  LogOut,
  Menu,
  X,
  Wrench,
} from "lucide-react";

interface NavItem {
  href:    string;
  label:   string;
  icon:    React.ReactNode;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/",           label: "Dashboard",    icon: <LayoutDashboard size={18} /> },
  { href: "/subjects",   label: "All Subjects", icon: <BookOpen         size={18} /> },
  { href: "/bookmarks",  label: "Bookmarks",    icon: <Bookmark         size={18} /> },
  { href: "/messages",   label: "Messages",     icon: <MessageSquare    size={18} /> },
  // Admin
  { href: "/admin",          label: "Admin",           icon: <Settings2 size={18} />, adminOnly: true },
  { href: "/admin/subjects", label: "Subjects (HTML)", icon: <BookOpen  size={18} />, adminOnly: true },
  { href: "/admin/settings", label: "Settings",        icon: <Settings2 size={18} />, adminOnly: true },
];

export function NavSidebar() {
  const { user, isAdmin, logout } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);

  async function handleLogout() {
    try {
      // Clear session cookie first
      await fetch("/api/auth/session", { method: "DELETE" });
      await logout();
    } catch {
      toast.error("Logout failed.");
    }
  }

  const NavContent = () => (
    <nav className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-5 border-b border-border">
        <Wrench size={22} className="text-primary" />
        <span className="font-bold text-lg">ToolDiePrep</span>
      </div>

      {/* Links */}
      <div className="flex-1 overflow-y-auto py-4 space-y-1 px-2">
        {/* User nav */}
        {visibleItems.filter((i) => !i.adminOnly).map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} onClick={() => setOpen(false)} />
        ))}

        {/* Admin section */}
        {isAdmin && (
          <>
            <div className="pt-4 pb-1 px-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Admin
              </p>
            </div>
            {visibleItems.filter((i) => i.adminOnly).map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} onClick={() => setOpen(false)} />
            ))}
          </>
        )}
      </div>

      {/* User / sign-in or logout */}
      <div className="border-t border-border p-4">
        {user ? (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary text-sm font-semibold">
              {user.displayName?.[0]?.toUpperCase() ?? "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user.displayName ?? "User"}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="text-muted-foreground hover:text-destructive transition-colors"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center w-full rounded-lg bg-primary text-primary-foreground py-2 text-sm font-medium hover:opacity-90 transition"
          >
            Sign in
          </Link>
        )}
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 border-r border-border bg-card shrink-0 sticky top-0 h-screen">
        <NavContent />
      </aside>

      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-4 py-3 bg-card border-b border-border">
        <div className="flex items-center gap-2">
          <Wrench size={20} className="text-primary" />
          <span className="font-bold">ToolDiePrep</span>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="text-muted-foreground hover:text-foreground"
        >
          <Menu size={22} />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative z-50 w-72 bg-card border-r border-border flex flex-col">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
            >
              <X size={20} />
            </button>
            <NavContent />
          </aside>
        </div>
      )}

      {/* Mobile top-bar spacer */}
      <div className="lg:hidden h-14 shrink-0" />
    </>
  );
}

function NavLink({
  item,
  pathname,
  onClick,
}: {
  item: NavItem;
  pathname: string;
  onClick: () => void;
}) {
  const active =
    item.href === "/"
      ? pathname === "/"
      : pathname.startsWith(item.href);

  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors
        ${active
          ? "bg-primary/15 text-primary"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
        }`}
    >
      {item.icon}
      {item.label}
    </Link>
  );
}

