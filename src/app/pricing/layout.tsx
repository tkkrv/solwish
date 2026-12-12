import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'SolWish is free: 0% fee on gifts. Premium extras and features for business are coming.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
