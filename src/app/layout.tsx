// ─────────────────────────────────────────────────────────────────────────────
// Root layout  –  wraps every page with providers and global styles.
// ─────────────────────────────────────────────────────────────────────────────
import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider }  from "next-themes";
import { Toaster }        from "react-hot-toast";
import { AuthProvider }   from "@/contexts/AuthContext";
import "@/app/globals.css";

const inter = Inter({
  subsets:  ["latin"],
  variable: "--font-inter",
  display:  "swap",
});

const jetbrains = JetBrains_Mono({
  subsets:  ["latin"],
  variable: "--font-jetbrains",
  display:  "swap",
});

export const metadata: Metadata = {
  title:       "ToolDiePrep – Interview Prep for Manufacturing Engineers",
  description: "AI-powered Q&A platform for Tool & Die, Tool Design, and Manufacturing Engineering interview preparation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrains.variable}`}
    >
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <AuthProvider>
            {children}
            <Toaster
              position="top-right"
              toastOptions={{
                style: {
                  background: "hsl(220 14% 11%)",
                  color:      "hsl(210 20% 92%)",
                  border:     "1px solid hsl(220 13% 20%)",
                },
              }}
            />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

