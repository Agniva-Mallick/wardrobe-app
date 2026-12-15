import { Heart } from 'lucide-react';
import { Link } from 'react-router';
import { statusInfo } from '@/domain/itemAttributes';
import { itemDisplayName } from '@/domain/itemName';
import type { Item } from '@/lib/supabase/types';
import { ItemPhoto } from './ItemPhoto';

export function ItemTile({ item }: { item: Item }) {
  const away = item.status !== 'clean';
  return (
    <Link
      to={`/closet/${item.id}`}
      className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
    >
      <div className="relative">
        <ItemPhoto
          path={item.thumb_path}
          colorHex={item.color_hex}
          alt=""
          className={`aspect-[3/4] rounded-xl ${away ? 'opacity-60' : ''}`}
        />
        {/* Badges are visual; screen readers get the same facts after the name (below). */}
        {away ? (
          <span
            aria-hidden
            className="absolute bottom-1.5 left-1.5 rounded-full bg-stone-900/80 px-2 py-0.5 text-xs font-medium text-white"
          >
            {statusInfo(item.status).short}
          </span>
        ) : null}
        {item.is_demo ? (
          <span
            aria-hidden
            className="absolute top-1.5 left-1.5 rounded-full bg-white/90 px-2 py-0.5 text-xs font-medium text-stone-700"
          >
            Demo
          </span>
        ) : null}
        {item.favorite ? (
          <Heart
            aria-hidden
            className="absolute top-1.5 right-1.5 size-5 fill-rose-500 text-white drop-shadow"
          />
        ) : null}
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm leading-snug font-medium group-hover:underline">
        {itemDisplayName(item)}
        {away ? <span className="sr-only">, {statusInfo(item.status).label}</span> : null}
        {item.favorite ? <span className="sr-only">, favourite</span> : null}
        {item.is_demo ? <span className="sr-only">, demo item</span> : null}
      </p>
    </Link>
  );
}
