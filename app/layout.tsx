import type { Metadata, Viewport } from "next";
import { Footer } from "@/components/Footer";
import "./globals.css";

export const metadata: Metadata = {
  title: "Work Flow",
  description:
    "One maintenance request number that Operations, Maintenance and Store all follow.",
  applicationName: "Work Flow",
  appleWebApp: {
    capable: true,
    title: "Work Flow",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" dir="ltr" className="h-full antialiased">
      <body className="min-h-dvh">
        <div className="flex min-h-dvh w-full flex-col">
          {children}
          <Footer />
        </div>
      </body>
    </html>
  );
}
