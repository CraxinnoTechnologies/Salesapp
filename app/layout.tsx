import type { Metadata } from "next";
import { Manrope } from "next/font/google";

import { PostHogProvider } from "@/components/observability/posthog-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: {
    default: "Sales SaaS",
    template: "%s · Sales SaaS",
  },
  description: "Leads, quotes, invoices, projects, and client portal in one place.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="en" suppressHydrationWarning className={cn(manrope.variable)}>
      <body className="min-h-svh font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <PostHogProvider>{children}</PostHogProvider>
          {/* Render surface only — the ?toast= URL listener is mounted in the
              authed (app/admin) layouts so public share links can't inject
              arbitrary toast text. */}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
