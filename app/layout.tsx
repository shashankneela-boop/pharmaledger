import "@fontsource-variable/inter/index.css";
import "./globals.css";
export const metadata = {
  title: "PharmaLedger",
  description: "Pharmacy purchases, commercial terms and payments",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
