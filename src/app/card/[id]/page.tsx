import type { Metadata } from 'next';
import { cache } from 'react';
import { getCard } from '@/lib/server/contributions';
import NotFoundCard from '@/components/NotFoundCard';
import CardView from './CardView';

const loadCard = cache(async (id: string) => {
  try {
    return await getCard(id);
  } catch (err) {
    console.error('[card page]', err);
    return null;
  }
});

export async function generateMetadata({ params }: PageProps<'/card/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const data = await loadCard(id);
  if (!data) return { title: 'Greeting card', robots: { index: false } };
  const { card, wish } = data;
  const title = `🎁 ${card.anonymous ? 'Anonymous' : card.from || 'Friend'} → ${wish.creatorName || 'SolWish'}`;
  const description = card.msg && !card.hidden ? `“${card.msg.slice(0, 140)}”` : wish.title;
  return { title, description, robots: { index: false }, openGraph: { title, description }, twitter: { title, description } };
}

export default async function CardPage({ params }: PageProps<'/card/[id]'>) {
  const { id } = await params;
  const data = await loadCard(id);
  if (!data) return <NotFoundCard kind="card" />;
  // Сумму подарка на публичной открытке не показываем и в страницу не передаём.
  return <CardView card={{ ...data.card, amount: 0 }} wish={data.wish} />;
}
