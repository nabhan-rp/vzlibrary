'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Atom, BookMarked, BookOpen, Layers } from 'lucide-react';
import type { LibraryItem } from '@/lib/types';

export function CoverArtwork({
  item,
  aspectClass = 'aspect-[3/4]',
  className = '',
  priority = false,
}: {
  item: LibraryItem;
  aspectClass?: string;
  className?: string;
  priority?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const CategoryIcon =
    item.category === 'books'
      ? BookOpen
      : item.category === 'comic'
        ? Layers
        : item.category === 'manga'
          ? BookMarked
          : Atom;

  if (item.coverImage && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-slate-100 dark:bg-[#191E28] ${aspectClass} ${className}`}
      >
        <Image
          src={item.coverImage}
          alt={`Sampul ${item.title} oleh ${item.author}`}
          fill
          priority={priority}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent"
        />
        <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[11px] tracking-wide text-white/95">
          {item.accessionNumber}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden p-5 ${aspectClass} ${className}`}
      style={{
        backgroundColor: item.coverPalette.bg,
        color: item.coverPalette.ink,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: `radial-gradient(circle at 85% 18%, ${item.coverPalette.accent}, transparent 55%)`,
        }}
      />
      <div className="relative flex items-center justify-between border-b border-white/15 pb-3">
        <span className="font-mono text-[11px] tracking-wider opacity-85">
          {item.accessionNumber}
        </span>
        <CategoryIcon className="h-4 w-4 opacity-80" aria-hidden="true" />
      </div>

      <div className="relative my-auto py-4">
        <p className="font-display text-lg font-semibold leading-snug tracking-tight line-clamp-3">
          {item.title}
        </p>
        <p className="mt-2 text-xs leading-relaxed opacity-80 line-clamp-2">
          {item.author}
        </p>
      </div>

      <div className="relative flex items-center justify-between border-t border-white/15 pt-3 font-mono text-[11px] opacity-85">
        <span>{item.formats.slice(0, 2).join(' · ')}</span>
        <span className="tabular-nums">{item.year}</span>
      </div>
    </div>
  );
}
