import React, { useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '../lib/theme';

export const LIGHT_CRYSTAL_COLORS = ['#5B8DEF', '#7FB2F5', '#8E7CE8'] as const;
export const DARK_CRYSTAL_COLORS = ['#FFFFFF', '#CFE4FF'] as const;
export const CRYSTAL_OPACITY = 0.45;
export const MOBILE_BREAKPOINT = 768;

interface TierConfig {
  count: number;
  minRadius: number;
  maxRadius: number;
  minSpeed: number;
  maxSpeed: number;
}

export function getCrystalTierConfig(width: number): TierConfig {
  if (width < MOBILE_BREAKPOINT) {
    return {
      count: 18,
      minRadius: 4,
      maxRadius: 8,
      minSpeed: 50,
      maxSpeed: 100,
    };
  }
  return {
    count: 38,
    minRadius: 5,
    maxRadius: 11,
    minSpeed: 65,
    maxSpeed: 130,
  };
}

export function getCrystalColors(theme: ThemeMode): readonly string[] {
  return theme === 'dark' ? DARK_CRYSTAL_COLORS : LIGHT_CRYSTAL_COLORS;
}

interface CrystalParticle {
  baseX: number;
  y: number;
  radius: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  angle: number;
  spinSpeed: number; // radians per second
  colorIndex: number;
}

const SPRITE_LOGICAL_RADIUS = 24;
const SPRITE_PADDING = 4;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Draws a six-armed ice crystal with two pairs of 60-degree side branches per arm
 * onto an offscreen canvas once per colour for reuse across frames.
 */
function createCrystalSprite(color: string, dpr: number): HTMLCanvasElement {
  const half = SPRITE_LOGICAL_RADIUS + SPRITE_PADDING;
  const size = half * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(dpr, dpr);
  ctx.translate(half, half);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = SPRITE_LOGICAL_RADIUS;
  const armAngleStep = Math.PI / 3; // 60 degrees between the 6 arms
  const branchAngle = Math.PI / 3; // 60 degrees side branches

  const pairs = [
    { at: r * 0.44, len: r * 0.34, width: 2.0 },
    { at: r * 0.74, len: r * 0.22, width: 1.7 },
  ];

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate(i * armAngleStep);

    // Main arm
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.stroke();

    // Two pairs of side branches at 60 degrees
    for (const pair of pairs) {
      const dx = Math.sin(branchAngle) * pair.len;
      const dy = Math.cos(branchAngle) * pair.len;
      ctx.lineWidth = pair.width;
      ctx.beginPath();
      ctx.moveTo(0, -pair.at);
      ctx.lineTo(-dx, -(pair.at + dy));
      ctx.moveTo(0, -pair.at);
      ctx.lineTo(dx, -(pair.at + dy));
      ctx.stroke();
    }

    ctx.restore();
  }

  return canvas;
}

function makeParticle(
  width: number,
  height: number,
  cfg: TierConfig,
  colorCount: number,
  initialSpread: boolean,
): CrystalParticle {
  const radius = randomBetween(cfg.minRadius, cfg.maxRadius);
  const spinDegPerSec = randomBetween(5, 11) * (Math.random() < 0.5 ? -1 : 1);

  return {
    baseX: randomBetween(0, width),
    y: initialSpread ? randomBetween(0, height) : -radius * 1.6,
    radius,
    speed: randomBetween(cfg.minSpeed, cfg.maxSpeed),
    swayAmp: randomBetween(8, 26),
    swayFreq: randomBetween(0.65, 1.35),
    swayPhase: randomBetween(0, Math.PI * 2),
    angle: randomBetween(0, Math.PI * 2),
    spinSpeed: (spinDegPerSec * Math.PI) / 180,
    colorIndex: Math.floor(Math.random() * colorCount),
  };
}

interface CrystalSnowProps {
  theme: ThemeMode;
}

export const CrystalSnow: React.FC<CrystalSnowProps> = ({ theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spritesRef = useRef<HTMLCanvasElement[]>([]);
  const colorCountRef = useRef<number>(getCrystalColors(theme).length);
  const particlesRef = useRef<CrystalParticle[]>([]);
  const themeRef = useRef<ThemeMode>(theme);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Track prefers-reduced-motion changes dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Rebuild cached offscreen crystal sprites whenever the theme changes
  useEffect(() => {
    themeRef.current = theme;
    if (reducedMotion || typeof window === 'undefined') return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const colors = getCrystalColors(theme);
    spritesRef.current = colors.map((c) => createCrystalSprite(c, dpr));
    colorCountRef.current = colors.length;

    // Reassign color indices cleanly so every flake matches the active palette
    for (const p of particlesRef.current) {
      p.colorIndex = p.colorIndex % colors.length;
    }
  }, [theme, reducedMotion]);

  // Main animation lifecycle (mount only on home page, clean teardown on leave)
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let currentTierIsMobile = width < MOBILE_BREAKPOINT;

    const rebuildSprites = () => {
      const colors = getCrystalColors(themeRef.current);
      spritesRef.current = colors.map((c) => createCrystalSprite(c, dpr));
      colorCountRef.current = colors.length;
    };

    const resizeCanvas = (isInitial: boolean) => {
      const prevWidth = width;
      const prevHeight = height;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      rebuildSprites();

      const nextIsMobile = width < MOBILE_BREAKPOINT;
      const cfg = getCrystalTierConfig(width);

      if (isInitial || nextIsMobile !== currentTierIsMobile || particlesRef.current.length === 0) {
        currentTierIsMobile = nextIsMobile;
        particlesRef.current = Array.from({ length: cfg.count }, () =>
          makeParticle(width, height, cfg, colorCountRef.current, true),
        );
      } else if (prevWidth > 0 && prevHeight > 0) {
        const sx = width / prevWidth;
        const sy = height / prevHeight;
        for (const p of particlesRef.current) {
          p.baseX *= sx;
          p.y *= sy;
        }
      }
    };

    resizeCanvas(true);

    let rafId: number | null = null;
    let lastTime = performance.now();

    const frame = (now: number) => {
      if (document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = CRYSTAL_OPACITY;

      const sprites = spritesRef.current;
      const particles = particlesRef.current;
      const cfg = getCrystalTierConfig(width);
      const spriteScaleBase = (SPRITE_LOGICAL_RADIUS + SPRITE_PADDING) / SPRITE_LOGICAL_RADIUS;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speed * dt;
        p.swayPhase += p.swayFreq * dt;
        p.angle += p.spinSpeed * dt;

        const margin = p.radius * 1.6;
        if (p.y - margin > height) {
          particles[i] = makeParticle(width, height, cfg, colorCountRef.current, false);
          continue;
        }

        const drawX = p.baseX + Math.sin(p.swayPhase) * p.swayAmp;
        const sprite = sprites[p.colorIndex % sprites.length];
        if (!sprite) continue;

        const drawHalf = p.radius * spriteScaleBase;
        ctx.save();
        ctx.translate(drawX, p.y);
        ctx.rotate(p.angle);
        ctx.drawImage(sprite, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
        ctx.restore();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };

    const startLoop = () => {
      if (rafId !== null || document.hidden) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let resizeTimer: number | null = null;
    const handleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        resizeCanvas(false);
      }, 120);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);

    startLoop();

    return () => {
      stopLoop();
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      ctx.clearRect(0, 0, width, height);
      spritesRef.current = [];
      particlesRef.current = [];
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 40,
      }}
    />
  );
};
