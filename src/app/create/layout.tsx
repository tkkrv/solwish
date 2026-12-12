import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Create a wishlist',
  description: 'Make a wishlist with prices and links. Friends reserve gifts or transfer money straight to you.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
