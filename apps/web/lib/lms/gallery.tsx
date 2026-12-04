'use client';
import { useState } from 'react';

// Image gallery: one image at a time, keyboard arrows, thumbnails. Without
// JavaScript every image stays reachable through the thumbnail links.
export function Gallery({ images }: { images: { src: string; alt: string; caption: string | null }[] }) {
  const [at, setAt] = useState(0);
  const current = images[Math.min(at, images.length - 1)];
  const move = (step: number) => setAt((at + step + images.length) % images.length);
  return (
    <figure className="markup-gallery" aria-roledescription="galerie"
      onKeyDown={event => { if (event.key === 'ArrowRight') move(1); if (event.key === 'ArrowLeft') move(-1); }}>
      <div className="gallery-stage">
        {images.length > 1 && <button type="button" className="gallery-move" onClick={() => move(-1)} aria-label="Image précédente">‹</button>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.src} alt={current.alt} loading="lazy" />
        {images.length > 1 && <button type="button" className="gallery-move" onClick={() => move(1)} aria-label="Image suivante">›</button>}
      </div>
      <figcaption>
        <span>{current.caption ?? current.alt}</span>
        {images.length > 1 && <span className="muted"> · {at % images.length + 1} / {images.length}</span>}
      </figcaption>
      {images.length > 1 && (
        <ol className="gallery-thumbs">
          {images.map((item, index) => (
            <li key={index}>
              <button type="button" onClick={() => setAt(index)} aria-current={index === at ? 'true' : undefined} aria-label={'Image ' + (index + 1) + ' : ' + item.alt}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.src} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
