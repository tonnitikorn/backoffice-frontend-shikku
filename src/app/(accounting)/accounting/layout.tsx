"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { NavIcon, type NavIconName } from "@/components/NavIcon";
import { useAuthHydrated, useAuthStore } from "@/lib/authStore";

const NAV_GROUPS: { title: string; items: { href: string; label: string; icon: NavIconName }[] }[] = [
  {
    title: "รายรับ",
    items: [
      { href: "/accounting", label: "ยอดขายรายวัน", icon: "reports" },
      { href: "/accounting/sales", label: "เอกสารขาย", icon: "audit" },
    ],
  },
  {
    title: "รายจ่าย",
    items: [
      { href: "/accounting/expenses", label: "ค่าใช้จ่าย", icon: "expense" },
      { href: "/accounting/expenses/inbox", label: "รอดึงจากระบบร้าน", icon: "inbox" },
      { href: "/accounting/wht", label: "หัก ณ ที่จ่าย (50 ทวิ)", icon: "percent" },
    ],
  },
  {
    title: "พนักงาน",
    items: [
      { href: "/accounting/payroll", label: "เงินเดือน", icon: "wallet" },
      { href: "/accounting/employees", label: "รายชื่อพนักงาน", icon: "customers" },
      { href: "/accounting/employees/letters", label: "เอกสาร HR", icon: "letter" },
    ],
  },
  {
    title: "บัญชีและภาษี",
    items: [
      { href: "/accounting/ledger", label: "บัญชีและงบการเงิน", icon: "book" },
      { href: "/accounting/tax", label: "ภาษีและนำส่ง", icon: "bank" },
    ],
  },
  {
    title: "ข้อมูลตั้งต้น",
    items: [
      { href: "/accounting/contacts", label: "ผู้ติดต่อ", icon: "supplier" },
      { href: "/accounting/mappings", label: "รหัสสินค้า", icon: "promotion" },
      { href: "/accounting/settings", label: "ตั้งค่าบัญชี", icon: "settings" },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

/** The deepest menu entry containing this path, so /expenses/inbox doesn't also light up /expenses. */
function activeItem(pathname: string) {
  return NAV_ITEMS.filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
}

/**
 * The accounting team's own shell: no POS, stock or customer menus. This only
 * hides navigation; the backend refuses accountants everything outside
 * /api/auth and /api/accounting.
 */
export default function AccountingLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useAuthHydrated();
  const [menuOpen, setMenuOpen] = useState(false);
  const { accessToken, user, clear } = useAuthStore();
  const allowed = user?.role === "admin" || user?.role === "accountant";

  useEffect(() => {
    if (!hydrated) return;
    if (!accessToken || !user) router.replace("/login");
    else if (!allowed) router.replace("/dashboard");
  }, [hydrated, accessToken, user, allowed, router]);

  if (!hydrated) return <div className="flex flex-1 items-center justify-center text-sm text-zinc-400">กำลังโหลด...</div>;
  if (!accessToken || !user || !allowed) return null;

  const active = activeItem(pathname ?? "");

  const sidebar = (
    <aside className="flex h-full w-64 flex-col overflow-hidden rounded-2xl bg-white/90 shadow-card">
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand logo */}
          <img src="/logo-mark.png" alt="ShikkuLens" className="h-9 w-auto" />
          <span className="text-base font-semibold text-zinc-900">ฝ่ายบัญชี</span>
        </div>
        <button className="btn-ghost px-2 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="ปิดเมนู">
          <NavIcon name="close" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin] [scrollbar-color:var(--color-zinc-200)_transparent]">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="mt-4 first:mt-0">
            <p className="px-3 pb-1 text-xs font-semibold text-zinc-500">{group.title}</p>
            {group.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item === active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={`mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] transition-colors ${
                  item === active ? "bg-primary-100 font-semibold text-primary-900" : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                <NavIcon name={item.icon} />
                <span className="truncate">{item.label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-zinc-100 p-3">
        <p className="truncate px-3 pb-2 text-sm font-medium text-zinc-800">{user.name}</p>
        {user.role === "admin" && (
          <Link href="/dashboard" className="btn-ghost w-full justify-start gap-3">
            <NavIcon name="dashboard" />
            กลับระบบหลังร้าน
          </Link>
        )}
        <button
          className="btn-ghost w-full justify-start gap-3"
          onClick={() => {
            clear();
            router.push("/login");
          }}
        >
          <NavIcon name="logout" />
          ออกจากระบบ
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen print:block">
      <div className="sticky top-0 hidden h-screen shrink-0 py-3 pl-3 lg:block print:hidden">{sidebar}</div>
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
          <div className="h-full bg-white shadow-xl">{sidebar}</div>
          <div className="flex-1 bg-zinc-900/30" onClick={() => setMenuOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <header className="sticky top-0 z-30 flex items-center gap-2 bg-[#e0eff0]/85 px-4 py-2 backdrop-blur lg:hidden print:hidden">
          <button className="btn-ghost px-2" onClick={() => setMenuOpen(true)} aria-label="เปิดเมนู" aria-expanded={menuOpen}>
            <NavIcon name="menu" />
          </button>
          <span className="truncate text-sm font-semibold text-zinc-800">{active?.label ?? "ฝ่ายบัญชี"}</span>
        </header>
        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
          <div className="mx-auto flex max-w-[1400px] flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
