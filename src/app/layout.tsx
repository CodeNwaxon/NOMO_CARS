import type { Metadata } from "next";
import { Outfit, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { ChatProvider } from "@/context/ChatContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Navbar } from "@/components/Navbar";
import { Toaster } from "react-hot-toast";
import ReferralHandler from "@/components/ReferralHandler";
import VisitorTracker from "@/components/VisitorTracker";
import InstallPrompt from "@/components/InstallPrompt";
import MaintenanceGuard from "@/components/MaintenanceGuard";

const outfit = Outfit({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.nomocars.com"),
  title: "Vehicle Hire in Nigeria | Cars, Trucks & Boats | Nomo Cars",
  description: "Find and hire cars, trucks, boats, and other transport through Nomo Cars. Connect with drivers and businesses for reliable transport services.",
  applicationName: "Nomo Cars",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  openGraph: {
    title: "Vehicle Hire in Nigeria | Cars, Trucks & Boats | Nomo Cars",
    description: "Find and hire cars, trucks, boats, and other transport through Nomo Cars. Connect with drivers and businesses for reliable transport services.",
    siteName: "Nomo Cars",
    type: "website",
    locale: "en_NG",
    url: "https://www.nomocars.com",
    images: [{
      url: "https://res.cloudinary.com/lab9viho/image/upload/v1783341679/vcuxhi9nkvnju9wjddmq.jpg",
      width: 1200,
      height: 630,
      alt: "Nomo Cars"
    }]
  },
  twitter: {
    card: "summary_large_image",
    title: "Vehicle Hire in Nigeria | Cars, Trucks & Boats | Nomo Cars",
    description: "Find and hire cars, trucks, boats, and other transport through Nomo Cars. Connect with drivers and businesses for reliable transport services.",
    images: ["https://res.cloudinary.com/lab9viho/image/upload/v1783341679/vcuxhi9nkvnju9wjddmq.jpg"]
  },
  icons: {
    icon: "/favicon.png",
  },
  manifest: "/manifest.json"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${jetbrainsMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col" suppressHydrationWarning>
        <ReferralHandler />
        <VisitorTracker />
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <AuthProvider>
            <NotificationProvider>
              <ChatProvider>
                <Toaster position="top-center" />
                <MaintenanceGuard>
                  <Navbar />
                  {children}
                  <InstallPrompt />
                </MaintenanceGuard>
              </ChatProvider>
            </NotificationProvider>
          </AuthProvider>
        </ThemeProvider>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  // Clear all old caches first
                  if ('caches' in window) {
                    caches.keys().then(function(names) {
                      names.forEach(function(name) { caches.delete(name); });
                    });
                  }
                  navigator.serviceWorker.register('/sw.js').then(
                    function(registration) {
                      registration.update();
                      console.log('ServiceWorker registration successful with scope: ', registration.scope);
                    },
                    function(err) {
                      console.log('ServiceWorker registration failed: ', err);
                    }
                  );
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
