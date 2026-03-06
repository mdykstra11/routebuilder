import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/nav";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Campaign Tracker",
  description: "Postcard + Meta ad campaign tracking for pest control clients",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <html lang="en">
        <body>{children}</body>
      </html>
    );
  }

  const pendingActionsCount = await prisma.actionItem.count({
    where: { status: "pending" },
  });

  return (
    <html lang="en">
      <body>
        <div className="flex h-screen overflow-hidden">
          <Nav pendingActionsCount={pendingActionsCount} />
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-7xl mx-auto px-6 py-8">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
