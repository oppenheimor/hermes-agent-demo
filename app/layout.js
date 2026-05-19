import "./globals.css";

export const metadata = {
  title: "Hermes Agent Demo",
  description: "Two Next.js pages backed by a Hermes agent runtime",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
