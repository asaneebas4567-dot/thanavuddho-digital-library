import type { Metadata, Viewport } from "next";
import { Sarabun, Prompt, Kanit } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import BottomNav from "@/components/layout/BottomNav";
import AppProviders from "@/components/providers/AppProviders";

// 1. Reading & Long-form text font: Sarabun (Official Thai standard, comfortable loops for reading)
const sarabun = Sarabun({
  weight: ['300', '400', '500', '600', '700'],
  subsets: ["thai", "latin"],
  variable: "--font-sarabun",
  display: "swap",
});

// 2. UI, Navigation, Buttons & Tabs font: Prompt (Clean, modern, crisp sans-serif)
const prompt = Prompt({
  weight: ['300', '400', '500', '600', '700', '800'],
  subsets: ["thai", "latin"],
  variable: "--font-prompt",
  display: "swap",
});

// 3. Book Titles, Cover Displays & Headings font: Kanit (Prominent, bold, high-contrast like MEB / Ookbee)
const kanit = Kanit({
  weight: ['300', '400', '500', '600', '700', '800'],
  subsets: ["thai", "latin"],
  variable: "--font-kanit",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  themeColor: "#073B65",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://thanavuddho-digital-library.vercel.app"),
  title: {
    default: "Thanavuddho Digital Library | หอสมุดดิจิทัล พระครูปลัดสุวัฒนโพธิคุณ",
    template: "%s | Thanavuddho Digital Library",
  },
  description:
    "หอสมุดดิจิทัลเพื่อการศึกษา ค้นคว้า และพัฒนาจิตใจ รวบรวมหนังสือธรรมะฉบับลิขสิทธิ์ 3D Flipbook วิดีโอธรรมเทศนา พอดแคสต์ ข้อคิดธรรมะ 50+ เรื่อง และผู้ช่วย AI ธรรมะ โดย พระครูปลัดสุวัฒนโพธิคุณ (สมชาย ฐานวุฑฺโฒ)",
  keywords: [
    "Thanavuddho Digital Library",
    "หอสมุดดิจิทัล",
    "พระครูปลัดสุวัฒนโพธิคุณ",
    "สมชาย ฐานวุฑโฒ",
    "หนังสือธรรมะ",
    "มงคลชีวิต 38 ประการ",
    "พอดแคสต์ธรรมะ",
    "ข้อคิดธรรมะ",
  ],
  icons: {
    icon: [
      { url: "/images/thanavuddho-logo.svg", type: "image/svg+xml" },
      { url: "/images/logo.png", type: "image/png" },
    ],
    apple: "/images/logo.png",
  },
  openGraph: {
    type: "website",
    locale: "th_TH",
    siteName: "Thanavuddho Digital Library",
    title: "Thanavuddho Digital Library | หอสมุดดิจิทัล พระครูปลัดสุวัฒนโพธิคุณ",
    description:
      "คลังหนังสือธรรมะ 3D Flipbook วิดีโอไร้โฆษณา พอดแคสต์ และข้อคิดธรรมะเพื่อการพัฒนาจิตใจ เปิดให้บริการอ่านฟรีตลอด 24 ชั่วโมง",
    images: [
      {
        url: "/images/logo-lockup.jpg",
        width: 1200,
        height: 630,
        alt: "Thanavuddho Digital Library — หอสมุดดิจิทัล พระครูปลัดสุวัฒนโพธิคุณ",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Thanavuddho Digital Library | หอสมุดดิจิทัล พระครูปลัดสุวัฒนโพธิคุณ",
    description:
      "คลังหนังสือธรรมะ 3D Flipbook วิดีโอ พอดแคสต์ และข้อคิดธรรมะเพื่อการพัฒนาจิตใจ",
    images: ["/images/logo-lockup.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${sarabun.variable} ${prompt.variable} ${kanit.variable} overflow-x-hidden scroll-smooth`}>
      <body
        className="font-sans antialiased min-h-screen flex flex-col bg-white text-[#1E293B] overflow-x-hidden w-full"
      >
        <AppProviders>
          <Navbar />
          <main className="flex-grow pb-20 lg:pb-0 w-full overflow-x-hidden">
            {children}
          </main>
          <Footer />
        </AppProviders>
      </body>
    </html>
  );
}
