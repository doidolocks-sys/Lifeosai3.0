import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Orbitron } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";
import { AmbientBackground } from "@/components/cyber/ambient-background";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const display = Orbitron({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "LIFE OS IA — Neural Command Center",
  description:
    "Sistema operacional de vida com IA. Dashboard central, rotinas, tarefas, humor, paternidade e gastos em um painel cyberpunk.",
  keywords: [
    "LIFE OS",
    "produtividade IA",
    "cyberpunk dashboard",
    "gestão de vida",
    "Next.js",
  ],
  authors: [{ name: "LIFE OS IA" }],
  icons: {
    icon: "/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className="dark">
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${mono.variable} ${display.variable} antialiased bg-background text-foreground min-h-screen`}
      >
        <AmbientBackground />
        <Providers>{children}</Providers>
        <Toaster />
        <SonnerToaster />
      </body>
    </html>
  );
}
