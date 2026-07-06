import Link from "next/link";
import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export function MarketingShell({ children }: { children: ReactNode }): React.ReactElement {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-6">
          <Link href="/" className="font-semibold tracking-tight">
            Sales SaaS
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link href="/pricing" className="px-3 py-1.5 text-muted-foreground hover:text-foreground">
              Pricing
            </Link>
            <Link href="/features" className="px-3 py-1.5 text-muted-foreground hover:text-foreground">
              Features
            </Link>
            <Link href="/help" className="px-3 py-1.5 text-muted-foreground hover:text-foreground">
              Help
            </Link>
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/signup">Get started</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Sales SaaS</span>
          <span>Built with Next.js</span>
        </div>
      </footer>
    </div>
  );
}

type SidebarLink = { href: string; label: string };

type AppShellProps = {
  brand: string;
  subtitle?: string;
  links: SidebarLink[];
  children: ReactNode;
};

export function AppShell({ brand, subtitle, links, children }: AppShellProps): React.ReactElement {
  return (
    <div className="grid min-h-svh grid-cols-[260px_1fr] bg-background">
      <aside className="flex flex-col border-r bg-sidebar text-sidebar-foreground">
        <div className="border-b border-sidebar-border px-6 py-5">
          <div className="font-semibold tracking-tight">{brand}</div>
          {subtitle ? <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div> : null}
        </div>
        <nav className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="flex flex-col">
        <header className="flex h-14 items-center justify-between border-b px-6">
          <div className="text-sm text-muted-foreground">{subtitle ?? brand}</div>
          <ThemeToggle />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
