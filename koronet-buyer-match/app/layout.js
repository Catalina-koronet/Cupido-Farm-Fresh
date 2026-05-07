import './globals.css';

export const metadata = {
  title: 'Koronet · Buyer-Vendor Match',
  description: 'Daily buyer review and vendor matching tool',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
