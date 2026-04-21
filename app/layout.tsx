
import { ColorSchemeScript, mantineHtmlProps } from "@mantine/core";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import type { Metadata } from "next";
import { DM_Mono, DM_Sans } from "next/font/google";
import { AppProviders } from "./app-providers";
import "./globals.css";

const geistSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const geistMono = DM_Mono({
  variable: "--font-dm-mono",
  weight: "300",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("http://localhost:3000"),
  title: {
    default: "Center Centre Email Tool",
    template: "%s | Center Centre Email Tool",
  },
  description:
    "Local-only internal workflow app for selecting schedules, reviewing variables, filling templates, and publishing Center Centre email campaigns.",
  applicationName: "Center Centre Email Tool",
  keywords: [
    "Center Centre",
    "email operations",
    "local-only",
    "internal tooling",
  ],
  openGraph: {
    title: "Center Centre Email Tool",
    description:
      "Local-only internal workflow app for selecting schedules, reviewing variables, filling templates, and publishing Center Centre email campaigns.",
    siteName: "Center Centre Email Tool",
    type: "website",
  },
  robots: {
    index: false,
    follow: false,
  },
  twitter: {
    card: "summary",
    title: "Center Centre Email Tool",
    description:
      "Local-only internal workflow app for selecting schedules, reviewing variables, filling templates, and publishing Center Centre email campaigns.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased `}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
