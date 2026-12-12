'use client';

import { LanguageProvider } from '@/i18n/LanguageProvider';
import type { Locale } from '@/i18n';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './Toast';

export default function ClientProviders({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <AuthProvider>
      <LanguageProvider initialLocale={locale}>
        <ToastProvider>{children}</ToastProvider>
      </LanguageProvider>
    </AuthProvider>
  );
}
