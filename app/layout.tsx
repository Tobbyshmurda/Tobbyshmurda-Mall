import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tobbyshmurda Mall | Everything you need, all in one mall",
  description: "Shop new and fairly used products, discover hard-to-find spare parts, buy foodstuffs and order from bars and restaurants on Tobbyshmurda Mall.",
  applicationName: "Tobbyshmurda Mall",
  metadataBase: new URL("https://tobbyshmurda-mall.com"),
  openGraph: {
    title: "Tobbyshmurda Mall",
    description: "Everything you need. All in one marketplace.",
    type: "website"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}