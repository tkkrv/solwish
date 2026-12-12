import type { Metadata } from 'next';
import { cache } from 'react';
import { getWish, publicWish } from '@/lib/server/wishes';
import { getSiteUrl } from '@/lib/server/site';
import { absoluteUrl } from '@/lib/config';
import { formatMoney } from '@/lib/money';
import WishView from '@/components/wish/WishView';
import NotFoundCard from '@/components/NotFoundCard';

const loadWish = cache(async (id: string) => {
  try {
    return await getWish(id);
  } catch (err) {
    console.error('[wish page]', err);
    return null;
  }
});

export async function generateMetadata({ params }: PageProps<'/w/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const wish = await loadWish(id);
  if (!wish) return { title: 'Wishlist not found', robots: { index: false } };
  const site = await getSiteUrl();
  const description = `${wish.creatorName ? `${wish.creatorName} · ` : ''}${formatMoney(wish.goal, wish.currency)} · ${
    wish.description || 'Reserve a gift or chip in and leave a greeting card.'
  }`.slice(0, 200);
  return {
    title: wish.title,
    description,
    // Реквизиты видны на странице — не индексируем вишлисты в поиске.
    robots: { index: false, follow: false },
    openGraph: { title: wish.title, description, url: `${site}/w/${wish.id}` },
    twitter: { card: 'summary_large_image', title: wish.title, description },
  };
}

export default async function WishPage({ params }: PageProps<'/w/[id]'>) {
  const { id } = await params;
  const wish = await loadWish(id);
  if (!wish) return <NotFoundCard kind="wish" />;
  const site = await getSiteUrl();
  const pub = publicWish(wish);
  return <WishView wish={{ ...pub, iconUrl: absoluteUrl(pub.iconUrl, site) }} />;
}
