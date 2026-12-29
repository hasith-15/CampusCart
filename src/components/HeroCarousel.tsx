import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getBannerEmoji, getCategoryImage } from '../lib/emoji';
import type { Banner, Category } from '../types/database';

interface HeroCarouselProps {
  banners: Banner[];
  categoryById: Map<string, Category>;
  onBannerAction: (categoryId: string | null) => void;
  onDefaultShopClick: () => void;
}

const AUTO_SLIDE_MS = 4500;

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  banners,
  categoryById,
  onBannerAction,
  onDefaultShopClick,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = banners.length;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, count]);

  const scrollToSlide = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track || count === 0) return;
      const safeIndex = ((index % count) + count) % count;
      track.scrollTo({
        left: safeIndex * track.clientWidth,
        behavior: 'smooth',
      });
      setActiveIndex(safeIndex);
    },
    [count],
  );

  // Keep active dot synced with manual touch swipe or trackpad scroll
  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < count) {
      setActiveIndex(nextIdx);
    }
  }, [activeIndex, count]);

  // Auto-slide every 4.5s (pauses on hover, touch, focus, or reduced motion)
  useEffect(() => {
    if (count <= 1 || paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth === 0) return;
      const current = Math.round(track.scrollLeft / track.clientWidth);
      const next = (current + 1) % count;
      track.scrollTo({
        left: next * track.clientWidth,
        behavior: 'smooth',
      });
      setActiveIndex(next);
    }, AUTO_SLIDE_MS);

    return () => window.clearInterval(timer);
  }, [count, paused]);

  // Keep scroll position aligned on viewport resize
  useEffect(() => {
    const onResize = () => {
      const track = trackRef.current;
      if (!track) return;
      track.scrollTo({ left: activeIndex * track.clientWidth, behavior: 'auto' });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeIndex]);

  // Fallback hero when no active banners exist
  if (count === 0) {
    return (
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Campus Convenience Store</div>
          <h1>
            Your campus
            <br />
            essentials,
            <br />
            <span>one cart away</span>
          </h1>
          <p>
            Snacks, drinks, stationery and more. Ordered in seconds and delivered to your hostel
            slot.
          </p>
          <button type="button" className="primary-cta" onClick={onDefaultShopClick}>
            Shop Now
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
        <div className="hero-art" aria-label="CampusCart shopping essentials">
          <div className="art-snack">
            <span>Chips</span>
            <small>CLASSIC</small>
          </div>
          <div className="art-drink">Cola</div>
          <div className="art-bag">
            <div className="art-cap" aria-hidden="true">
              🎓
            </div>
            <div>CampusCart</div>
          </div>
          <div className="art-pencil" aria-hidden="true">
            &#9998;
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="carousel"
      aria-label="Campus offers carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="carousel-track" ref={trackRef} onScroll={handleScroll}>
        {banners.map((banner, idx) => {
          const cat = banner.category_id ? categoryById.get(banner.category_id) : undefined;
          const catImg = getCategoryImage(cat?.name, cat?.icon);

          if (banner.image_url) {
            return (
              <div key={banner.id} className="carousel-slide">
                <button
                  type="button"
                  className="hero-banner-btn"
                  onClick={() => onBannerAction(banner.category_id)}
                  aria-label={banner.title}
                >
                  <img
                    src={banner.image_url}
                    alt={banner.title}
                    className="hero-banner-img"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                  />
                </button>
              </div>
            );
          }

          return (
            <div key={banner.id} className="carousel-slide">
              <div className="hero carousel-hero">
                <div className="hero-copy">
                  <div className="eyebrow">{cat ? cat.name : 'Campus Offer'}</div>
                  <h1>{banner.title}</h1>
                  {banner.text ? <p>{banner.text}</p> : null}
                  <button
                    type="button"
                    className="primary-cta"
                    onClick={() => onBannerAction(banner.category_id)}
                  >
                    {cat ? `Shop ${cat.name}` : 'Shop Now'}
                    <span aria-hidden="true">&rarr;</span>
                  </button>
                </div>

                <div className="hero-slide-visual" aria-hidden="true">
                  {catImg ? (
                    <img
                      src={catImg}
                      alt=""
                      className="hero-slide-cat-img"
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      draggable={false}
                    />
                  ) : (
                    <span className="hero-slide-emoji">
                      {getBannerEmoji(cat?.name, cat?.icon)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <>
          <button
            type="button"
            className="carousel-arrow prev"
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="Previous banner"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <button
            type="button"
            className="carousel-arrow next"
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="Next banner"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>

          <div className="carousel-dots" role="tablist" aria-label="Banner slides">
            {banners.map((banner, idx) => (
              <button
                key={banner.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Show banner ${idx + 1}: ${banner.title}`}
                className={idx === activeIndex ? 'carousel-dot active' : 'carousel-dot'}
                onClick={() => scrollToSlide(idx)}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
};
