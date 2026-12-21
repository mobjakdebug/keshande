import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'کشنده — حل هوشمند آزمون با دست‌خط واقعی فارسی',
  description:
    'سوالات و پاسخ‌برگ خود را آپلود کنید تا کشنده آن‌ها را دقیق حل کرده و با دست‌خط کاملاً طبیعی فارسی، مثل عکس واقعی دوربین، روی همان پاسخ‌برگ بنویسد.',
  openGraph: {
    title: 'کشنده — حل هوشمند آزمون با دست‌خط واقعی فارسی',
    description:
      'حل کامل آزمون‌های ساده و پیچیده با خروجی طبیعی و دست‌نویس روی پاسخ‌برگ اختصاصی شما.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'کشنده — حل هوشمند آزمون با دست‌خط واقعی فارسی',
    description:
      'حل کامل آزمون‌های ساده و پیچیده با خروجی طبیعی و دست‌نویس روی پاسخ‌برگ اختصاصی شما.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Gulzar&family=Harmattan:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Lateef:wght@400;500;600;700&family=Markazi+Text:wght@400;500;600&family=Mirza:wght@400;500;600;700&family=Vazirmatn:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className="min-h-screen antialiased bg-[#f5f4f0] text-[#16202e]">
        {children}
      </body>
    </html>
  );
}
