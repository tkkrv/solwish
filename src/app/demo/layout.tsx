import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Demo',
  description: 'See a SolWish wishlist the way friends see it: reservations, the gift flow and the AI greeting helper.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
