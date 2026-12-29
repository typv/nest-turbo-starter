import type { Metadata } from 'next';
import { Geist_Mono, Inter } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { SITE_URL } from '@/lib/utils/site-url';
import { getLocale, getRequestMessages, getTranslator } from '@/i18n/server';
import './globals.css';

const inter = Inter({
   variable: '--font-inter',
   subsets: ['latin', 'vietnamese'],
});

const geistMono = Geist_Mono({
   variable: '--font-geist-mono',
   subsets: ['latin'],
});

export async function generateMetadata(): Promise<Metadata> {
   const locale = await getLocale();
   const t = await getTranslator('common');

   return {
      title: {
         template: '%s | Circle',
         default: t('siteTitle'),
      },
      description: t('siteDescription'),
      openGraph: {
         type: 'website',
         locale: locale === 'vi' ? 'vi_VN' : 'en_US',
         url: SITE_URL,
         siteName: 'Circle',
      },
      keywords: ['project-management', 'issues', 'cycles', 'linear-clone', 'agile'],
   };
}

import { ThemeProvider } from '@/components/layout/theme-provider';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { AuthProvider } from '@/components/providers/auth-provider';
import { I18nProvider } from '@/components/providers/i18n-provider';
import { QueryProvider } from '@/providers/query-provider';
import NextTopLoader from 'nextjs-toploader';

export default async function RootLayout({
   children,
}: Readonly<{
   children: React.ReactNode;
}>) {
   const { locale, messages } = await getRequestMessages();

   return (
      <html
         lang={locale}
         className={`${inter.variable} ${geistMono.variable}`}
         suppressHydrationWarning
      >
         <head>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
         </head>
         <body className="antialiased bg-background" suppressHydrationWarning>
            <NextTopLoader
               color="#5E6AD2"
               initialPosition={0.08}
               crawlSpeed={200}
               height={2.5}
               crawl={true}
               showSpinner={false}
               easing="ease"
               speed={200}
               shadow="0 0 10px #5E6AD2,0 0 5px #5E6AD2"
               zIndex={1600}
            />
            <I18nProvider locale={locale} messages={messages}>
               <NuqsAdapter>
                  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
                     <QueryProvider>
                        <AuthProvider>
                           {children}
                           <Toaster />
                        </AuthProvider>
                     </QueryProvider>
                  </ThemeProvider>
               </NuqsAdapter>
            </I18nProvider>
         </body>
      </html>
   );
}
