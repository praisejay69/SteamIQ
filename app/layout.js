import './globals.css';

export const metadata = {
  title: 'SteamIQ',
  description: 'AI-powered boiler diagnostics',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}