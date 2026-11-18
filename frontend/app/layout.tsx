import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Course Studio — Create something worth learning",
  description:
    "A simple workspace to turn teaching materials into reviewed quizzes and narrated video lessons.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
