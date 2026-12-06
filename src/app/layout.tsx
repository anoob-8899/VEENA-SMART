import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { InitialLoadingScreen } from "@/components/ui/InitialLoadingScreen";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Veena Driving School — Changanassery, Kerala, India",
  description:
    "Official digital management platform for Veena Driving School, Changanassery, Kerala, India.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(sessionStorage.getItem("veena_startup_splash_played")==="1"){document.documentElement.setAttribute("data-veena-splash-done","1")}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#F6F8FB] text-[#102B50] selection:bg-[#E6F0FD] selection:text-[#102B50]">
        <InitialLoadingScreen />
        {children}
      </body>
    </html>
  );
}
