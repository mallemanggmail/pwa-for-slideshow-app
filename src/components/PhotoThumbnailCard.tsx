import React, {useEffect, useRef, useState} from 'react';
import {EyeOff, Heart, ImageIcon, Play, RotateCw} from 'lucide-react';
import {PhotoItem} from '../types/photo';
import {formatBytes, formatPhotoDate} from '../lib/sdCardAccess';

interface PhotoThumbnailCardProps {
  photo: PhotoItem;
  index: number;
  globalRotation: 0 | 90 | 180 | 270;
  onOpen: (index: number) => void;
  onToggleFavorite: (id: string) => void;
  onRotate: (id: string) => void;
  onToggleHidden: (id: string) => void;
}

export const PhotoThumbnailCard: React.FC<PhotoThumbnailCardProps> = ({
  photo,
  index,
  globalRotation,
  onOpen,
  onToggleFavorite,
  onRotate,
  onToggleHidden,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(index < 12);
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      {rootMargin: '280px 0px'},
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (photo.url) {
      setObjectUrl(photo.url);
      setLoadFailed(false);
      return;
    }

    if (!inView || !photo.file) {
      setObjectUrl('');
      return;
    }

    const url = URL.createObjectURL(photo.file);
    setObjectUrl(url);
    setLoadFailed(false);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [inView, photo.file, photo.url]);

  const effectiveRotation = ((photo.rotation + globalRotation) % 360) as 0 | 90 | 180 | 270;
  const cleanTitle = photo.name.replace(/\.[^/.]+$/, '');

  return (
    <div
      ref={cardRef}
      className={`group flex flex-col ${photo.hidden ? 'opacity-50' : 'opacity-100'} transition-opacity duration-200`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#EAEAE6] dark:bg-[#141418] border border-black/[0.06] dark:border-white/[0.06]">
        <button
          type="button"
          onClick={() => onOpen(index)}
          aria-label={`Play slideshow from ${cleanTitle}`}
          className="relative h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D99B26] focus-visible:ring-inset"
        >
          {objectUrl && !loadFailed ? (
            <img
              src={objectUrl}
              alt={cleanTitle}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setLoadFailed(true)}
              style={{
                transform: effectiveRotation ? `rotate(${effectiveRotation}deg)` : undefined,
              }}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#E7E5E0] to-[#DCDAD3] px-4 text-center dark:from-[#18181D] dark:to-[#111114]">
              <ImageIcon className="h-6 w-6 text-[#6B6B73] dark:text-[#71717A]" strokeWidth={1.5} />
              <span className="max-w-full truncate text-xs text-[#52525B] dark:text-[#A1A1AA]">
                {loadFailed ? 'Cannot decode image' : cleanTitle}
              </span>
            </div>
          )}

          {/* Subtle hover play scrim */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/25">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </span>
          </div>
        </button>

        {/* Quiet corner action controls */}
        <div className="absolute right-2 top-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:duration-200 sm:group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(photo.id);
            }}
            aria-label={photo.favorite ? 'Remove from favorites' : 'Add to favorites'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-md transition-colors cursor-pointer ${
              photo.favorite
                ? 'bg-[#D99B26] text-[#0A0A0B]'
                : 'bg-black/55 text-white hover:bg-black/80'
            }`}
          >
            <Heart className={`h-4 w-4 ${photo.favorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(photo.id);
            }}
            aria-label="Rotate 90 degrees"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/80 cursor-pointer"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleHidden(photo.id);
            }}
            aria-label={photo.hidden ? 'Include in slideshow' : 'Skip in slideshow'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-md transition-colors cursor-pointer ${
              photo.hidden
                ? 'bg-white text-[#141416]'
                : 'bg-black/55 text-white hover:bg-black/80'
            }`}
          >
            <EyeOff className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Zero-pill clean metadata */}
      <div className="mt-2.5 flex items-baseline justify-between gap-3 px-0.5">
        <p className="truncate text-sm font-medium text-[#141416] dark:text-[#F4F4F5]">
          {cleanTitle}
        </p>
        <span className="font-mono-tabular shrink-0 text-[11px] text-[#6B6B73] dark:text-[#8E8E98]">
          {formatBytes(photo.size)}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 truncate px-0.5 text-xs text-[#6B6B73] dark:text-[#8E8E98]">
        <span className="truncate">{photo.folder}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0 tabular-nums">{formatPhotoDate(photo.lastModified)}</span>
        {photo.hidden && (
          <>
            <span aria-hidden="true">·</span>
            <span className="shrink-0 text-[#B45309] dark:text-[#D99B26]">Skipped</span>
          </>
        )}
      </div>
    </div>
  );
};
