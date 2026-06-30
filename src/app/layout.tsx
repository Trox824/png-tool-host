import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist } from "next/font/google";
import { Toaster } from "sonner";

import { TRPCReactProvider } from "~/trpc/react";
import { AppSidebar } from "~/components/shared/app-sidebar";

export const metadata: Metadata = {
  title: "PNG Tool Host",
  description: "PNG Tool Host — internal tooling platform",
  icons: [{ rel: "icon", url: "/favicon.ico" }],
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable}`}>
      <body>
        <TRPCReactProvider>
          <div className="flex h-screen bg-canvas text-ink">
            <AppSidebar />
            <main className="min-h-0 flex-1 overflow-auto p-8">
              {children}
            </main>
          </div>
        </TRPCReactProvider>
        <Toaster />
      </body>
    </html>
  );
}
