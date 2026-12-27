import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tobbyshmurda Mall | Everything you need, all in one mall",
  description: "A Nigeria-first marketplace connecting shoppers, farmers, fishers, producers, wholesalers, retailers and service providers with everyday goods, food, specialist supplies and flexible fulfilment.",
  applicationName: "Tobbyshmurda Mall",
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