import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FollowSuggestionProvider } from "@/components/follow-suggestion/follow-suggestion-provider";
import { Header } from "@/components/header";
import { Providers } from "@/components/providers";
import { PurchaseModeBanner } from "@/components/purchase-mode/purchase-mode-banner";
import { PurchaseModeProvider } from "@/components/purchase-mode/purchase-mode-provider";
import { Toaster } from "@/components/ui/sonner";
import { PurchaseMode } from "@/lib/purchase-mode";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: t("title"), description: t("description") };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const t = await getTranslations("Metadata");
  return (
    <html
      lang={locale}
      className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <Providers>
            {/* a leitura do cookie, sem esperar: só quem usa o modo espera */}
            <PurchaseModeProvider mode={PurchaseMode.isOn()}>
              <FollowSuggestionProvider>
                <Header />
                <Suspense fallback={null}>
                  <PurchaseModeBanner />
                </Suspense>
                {children}
              </FollowSuggestionProvider>
            </PurchaseModeProvider>
          </Providers>
        </NextIntlClientProvider>
        <Toaster containerAriaLabel={t("notifications")} />
      </body>
    </html>
  );
}
