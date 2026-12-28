import type { Metadata, Viewport } from "next";
import { Cinzel, Cormorant_Garamond, IM_Fell_English, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { AccessibilityWidget } from "@/components/layout/AccessibilityWidget";
import "./globals.css";
import "./studio.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const imFell = IM_Fell_English({
  variable: "--font-im-fell",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = { viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://www.toposterity.ai"
  ),
  title: "To Posterity",
  description:
    "Letters to posterity. In your own voice. Record your stories and leave a legacy your family will read for generations.",
  openGraph: {
    title: "To Posterity",
    description:
      "Letters to posterity. In your own voice. Record your stories and leave a legacy your family will read for generations.",
    type: "website",
    siteName: "To Posterity",
  },
  twitter: {
    card: "summary_large_image",
    title: "To Posterity",
    description:
      "Letters to posterity. In your own voice. Record your stories and leave a legacy your family will read for generations.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cinzel.variable} ${cormorant.variable} ${imFell.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-body">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <AccessibilityWidget />
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
