import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ErrorBoundary from "@/modules/common/error/components/ErrorBoundary";
import Nav from "@/modules/common/components/Nav";
import CustomToaster from "@/modules/common/components/CustomToaster";
import ProgramsConfig from "@/modules/solana/common/components/ProgramsConfig";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Staking App",
  description: "A Solana-powered staking app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ProgramsConfig>
          <ErrorBoundary>
            <div className="min-h-screen flex flex-col bg-background text-foreground">
              <Nav />
              <main className="flex-grow">{children}</main>
            </div>
          </ErrorBoundary>
          <CustomToaster />
        </ProgramsConfig>
      </body>
    </html>
  );
}
