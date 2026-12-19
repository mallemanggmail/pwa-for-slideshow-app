import {useEffect, useRef, useState} from 'react';
import {PhotoItem} from '../types/photo';

/**
 * Memory-safe Object URL hook for a sliding window of photos.
 * Prevents low-RAM older Android devices from exhausting memory when
 * browsing hundreds or thousands of high-resolution SD card images.
 */
export function useObjectUrlWindow(photos: PhotoItem[], activeIndex: number, radius = 2) {
  const cacheRef = useRef<Map<string, string>>(new Map());
  const [, setVersion] = useState(0);

  useEffect(() => {
    const cache = cacheRef.current;
    const keepIds = new Set<string>();
    const total = photos.length;

    if (total > 0) {
      for (let offset = -radius; offset <= radius; offset++) {
        const idx = ((activeIndex + offset) % total + total) % total;
        const item = photos[idx];
        if (!item) continue;
        keepIds.add(item.id);
        if (item.file && !cache.has(item.id)) {
          cache.set(item.id, URL.createObjectURL(item.file));
        }
      }
    }

    let changed = false;
    for (const [id, url] of cache.entries()) {
      if (!keepIds.has(id)) {
        URL.revokeObjectURL(url);
        cache.delete(id);
        changed = true;
      }
    }

    if (changed) {
      setVersion((v) => v + 1);
    }
  }, [photos, activeIndex, radius]);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  const getUrl = (photo: PhotoItem | undefined): string => {
    if (!photo) return '';
    if (photo.url) return photo.url;
    const cached = cacheRef.current.get(photo.id);
    if (cached) return cached;
    if (photo.file) {
      const created = URL.createObjectURL(photo.file);
      cacheRef.current.set(photo.id, created);
      return created;
    }
    return '';
  };

  return {getUrl};
}
