import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Saathi · AI interpreter for newcomers",
  description: "Interpreting between Hindi and English or French for routine clinic, housing and city calls.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
