import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { AuthThemeProvider } from '@/components/providers/AuthThemeProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';

export const metadata: Metadata = {
  title: 'RaktMitra | Emergency Blood Donor Coordination Platform',
  description:
    'Every Drop Counts. Every Connection Saves Lives. Connect patients and verified hospitals with eligible nearby blood donors using multi-wave geospatial matching.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col font-sans">
        <AuthThemeProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </AuthThemeProvider>
      </body>
    </html>
  );
}
