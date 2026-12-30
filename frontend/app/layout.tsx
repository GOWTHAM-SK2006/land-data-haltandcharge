import type { Metadata, Viewport } from 'next';
import { MotionProvider } from '@/components/MotionPrimitives';
import './globals.css';

export const metadata: Metadata = {
  title: 'Halt & Charge | Site Visit Tracker',
  description:
    'Mobile-first Halt & Charge site visit dashboard, Leads management, OpenStreetMap + Google Maps GPS capture, photo uploads, and branded PDF reports.',
  icons: {
    icon: '/logo.jpg',
    apple: '/logo.jpg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#15803d',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased text-gray-900">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
