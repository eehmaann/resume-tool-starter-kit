import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "[App name]",
  description:
    "A resume tool. People build master resumes, then create tailored resumes for specific job descriptions.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-page font-sans text-ink antialiased">
        <Nav />
        <main className="px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
