import { useEffect, useRef } from 'react';
import { ScrambleText } from '../animation/ScrambleText';
import { useAppearance } from '../../lib/theme';

const HLS_SRC =
  'https://stream.mux.com/bnYL6x5cAX6WiJv2pOKpITehZd3NVdXpj3ylJFpX5Lk.m3u8';

const CROSS_ICON =
  'https://cdn.prod.website-files.com/6720dd1ab6df0da205830ab1/686cc0f520a992816d8b15dc_bullet-list-cross.svg';

const CHECK_ICON =
  'https://cdn.prod.website-files.com/6720dd1ab6df0da205830ab1/686cc068490683bbb3377d04_bullet-list.svg';

const negatives = [
  'Dark, blurry, or unusable images are often discovered too late',
  'Manual image review consumes time and delays processing workflows',
  'Scattered uploads make identity records difficult to organize',
  'Repeated quality checks create inconsistent approval decisions',
  'Originals, enhanced files, and reports become difficult to track',
];

const positives = [
  'Automated quality checks identify brightness, blur, and face-size issues',
  'Zero-DCE enhancement improves low-light facial images automatically',
  'Face embeddings organize matching identities into person folders',
  'One image can be assigned securely to every detected person folder',
  'Centralized logs, reports, and downloads keep every action traceable',
];

function HlsVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return;

    // The stream (and the 400 KB hls.js player) is only fetched when the section comes near the screen, so the first view of the page stays light.
    let hls: { destroy(): void } | null = null;
    let cancelled = false;

    const start = async () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = HLS_SRC;
        video.play().catch(() => {});
        return;
      }
      const { default: Hls } = await import('hls.js');
      if (cancelled || !Hls.isSupported()) return;
      const player = new Hls({
        startLevel: -1,
        capLevelToPlayerSize: false,
        maxMaxBufferLength: 60,
        enableWorker: true,
      });
      hls = player;
      player.loadSource(HLS_SRC);
      player.attachMedia(video);
      player.on(Hls.Events.MANIFEST_PARSED, () => {
        if (player.levels.length > 0) {
          player.currentLevel = player.levels.length - 1;
        }
        video.play().catch(() => {});
      });
    };

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void start();
      }
    }, { rootMargin: '300px 0px' });
    observer.observe(video);

    return () => {
      cancelled = true;
      observer.disconnect();
      hls?.destroy();
    };
  }, []);

  return (
    <video
      ref={videoRef}
      autoPlay
      loop
      muted
      playsInline
      aria-label="FaceCloud AI processing visualization"
      style={{
        width: '160%',
        height: '160%',
        objectFit: 'cover',
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      }}
    />
  );
}

export default function FreedomSection() {
  /* Dark appearance: the original black band. Light appearance: the same layout on the page's own cream, with glass
     cards, ink text and the same orange accents. Every colour below that differs between the two is in `c`. */
  const [appearance] = useAppearance();
  const light = appearance === 'light';
  const c = light
    ? {
        ground: 'rgb(var(--a-surface-soft))',
        glow1: 'rgba(249, 115, 22, 0.14)',
        glow2: 'rgba(234, 88, 12, 0.08)',
        line: 'rgba(249, 115, 22, 0.20)',
        badgeBg: 'rgba(255, 255, 255, 0.72)',
        badgeText: 'rgb(var(--a-ink))',
        badgeEdge: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 8px 24px rgba(70, 45, 20, 0.12)',
        para: 'rgb(var(--a-ink-mute))',
        paraStrong: 'rgb(var(--a-ink))',
        negBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.82), rgba(255, 255, 255, 0.52))',
        negBorder: '1px solid rgba(239, 68, 68, 0.26)',
        negShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 10px 28px rgba(70, 45, 20, 0.10)',
        negText: 'rgb(var(--a-ink-mute))',
        posBg: 'linear-gradient(145deg, rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0.62))',
        posBorder: '1px solid rgba(16, 185, 129, 0.34)',
        posShadow: 'inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 28px rgba(70, 45, 20, 0.10)',
        posText: 'rgb(var(--a-ink))',
        orb: '0 0 0 8px rgba(249, 115, 22, 0.08), 0 24px 70px rgba(249, 115, 22, 0.28), 0 10px 30px rgba(70, 45, 20, 0.18)',
      }
    : {
        ground: '#000000',
        glow1: 'rgba(249, 115, 22, 0.08)',
        glow2: 'rgba(234, 88, 12, 0.05)',
        line: 'rgba(249, 115, 22, 0.08)',
        badgeBg: 'rgb(var(--a-shadow-rgb) / 0.72)',
        badgeText: '#FFFFFF',
        badgeEdge: 'inset 0 1px 0 rgb(var(--a-ink) / 0.06), 0 10px 30px rgba(249, 115, 22, 0.10)',
        para: '#9CA3AF',
        paraStrong: '#FFFFFF',
        negBg: 'linear-gradient(145deg, rgba(10, 10, 10, 0.90), rgba(5, 5, 5, 0.82))',
        negBorder: '1px solid rgba(239, 68, 68, 0.14)',
        negShadow: 'inset 0 1px 0 rgb(var(--a-ink) / 0.035), 0 14px 38px rgb(var(--a-shadow-rgb) / 0.26)',
        negText: '#9CA3AF',
        posBg: 'linear-gradient(145deg, rgba(20, 20, 20, 0.94), rgba(10, 10, 10, 0.86))',
        posBorder: '1px solid rgba(16, 185, 129, 0.16)',
        posShadow: 'inset 0 1px 0 rgb(var(--a-ink) / 0.04), 0 14px 40px rgb(var(--a-shadow-rgb) / 0.13)',
        posText: '#FFFFFF',
        orb: '0 0 0 8px rgba(249, 115, 22, 0.035), 0 24px 80px rgba(249, 115, 22, 0.20), 0 0 70px rgba(249, 115, 22, 0.08)',
      };

  return (
    <section
      id="methodology"
      className={`${light ? '' : 'on-dark '}freedom-section w-full flex flex-col items-center select-none`}
      style={{
        background: `
          radial-gradient(
            circle at 50% 45%,
            ${c.glow1},
            transparent 34%
          ),
          radial-gradient(
            circle at 80% 30%,
            ${c.glow2},
            transparent 26%
          ),
          ${c.ground}
        `,
        padding: 'clamp(48px, 6vw, 80px) clamp(16px, 3vw, 40px)',
        gap: '36px',
        borderTop: `1px solid ${c.line}`,
        borderBottom: `1px solid ${c.line}`,
      }}
    >
      {/* Header */}
      <div className="flex flex-col items-center gap-9 text-center">
        {/* Badge Pill */}
        <div
          className="flex items-center gap-2 text-lg font-medium rounded-full"
          style={{
            backgroundColor: c.badgeBg,
            border: '1px solid rgba(249, 115, 22, 0.22)',
            color: c.badgeText,
            backdropFilter: 'blur(16px) saturate(150%)',
            padding: 'clamp(10px, 0.9vw, 14px) clamp(14px, 1.25vw, 20px)',
            boxShadow: c.badgeEdge,
          }}
        >
          {/* Inline SVG for Badge */}
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#F97316"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-5 h-5 animate-spin"
            style={{ animationDuration: '3s' }}
          >
            <circle cx="12" cy="12" r="10" />
            <path d="m4.93 4.93 4.24 4.24" />
            <path d="m14.83 9.17 4.24-4.24" />
            <path d="m14.83 14.83 4.24 4.24" />
            <path d="m9.17 14.83-4.24 4.24" />
            <circle cx="12" cy="12" r="4" />
          </svg>
          <span style={{ fontSize: 'clamp(12px, 1.1vw, 15px)', fontWeight: 500, letterSpacing: '0.05em' }}>Control</span>
        </div>

        {/* Heading */}
        <h2
          className="font-bold tracking-tight text-ink font-display"
          style={{
            fontSize: 'clamp(28px, 3.5vw, 48px)',
            lineHeight: 1.2,
            margin: 0,
            filter: 'drop-shadow(0 0 20px rgba(249, 115, 22, 0.12))',
          }}
        >
          <ScrambleText text="Stop absorbing image chaos." /><br />
          <span className="bg-[#F97316] text-white px-2 py-0.5 inline-block font-bold mt-2">
            <ScrambleText text="Run FaceCloud with confidence." />
          </span>
        </h2>

        {/* Supporting sentence */}
        <p
          className="text-xs sm:text-sm md:text-base leading-relaxed max-w-[760px] mx-auto font-medium"
          style={{
            color: c.para,
            lineHeight: 1.6,
          }}
        >
          FaceCloud transforms unstructured facial images into <span style={{ color: c.paraStrong }}>enhanced</span>, <span style={{ color: c.paraStrong }}>validated</span>, <span style={{ color: c.paraStrong }}>identity-grouped</span>, and <span style={{ color: c.paraStrong }}>securely downloadable</span> results.
        </p>
      </div>

      {/* Three-Column Layout */}
      <div
        className="w-full flex flex-col lg:grid"
        style={{
          gridTemplateColumns: 'minmax(250px, 26vw) minmax(220px, 1fr) minmax(250px, 26vw)',
          columnGap: '36px',
          rowGap: '24px',
          alignItems: 'center',
          padding: '0 clamp(0px, 2.92vw, 40px)',
          maxWidth: '1600px',
          margin: '0 auto',
        }}
      >
        {/* Left Column: Negatives */}
        <div
          className="flex flex-col w-full"
          style={{
            gap: '12px',
          }}
        >
          {negatives.map((text, i) => (
            <div
              key={`neg-${i}`}
              className="flex flex-col w-full"
              style={{
                gap: '12px',
                padding: 'clamp(12px, 0.97vw, 16px) clamp(14px, 1.25vw, 20px)',
                borderRadius: '18px',
                background: c.negBg,
                border: c.negBorder,
                boxShadow: c.negShadow,
                backdropFilter: 'blur(18px) saturate(130%)',
              }}
            >
              <img
                src={CROSS_ICON}
                alt=""
                aria-hidden="true"
                style={{
                  width: 'clamp(16px, 1.25vw, 20px)',
                  height: 'auto',
                }}
              />
              <span
                style={{
                  fontSize: 'clamp(13px, 1.15vw, 17px)',
                  color: c.negText,
                  lineHeight: 1.4,
                  fontWeight: 400,
                }}
              >
                {text}
              </span>
            </div>
          ))}
        </div>

        {/* Center Column: HlsVideo Circle Wrapper */}
        <div
          className="flex items-center justify-center order-first lg:order-none"
          style={{
            alignSelf: 'center',
          }}
        >
          <div
            style={{
              position: 'relative',
              borderRadius: '50%',
              padding: '3px',
              background: 'conic-gradient(from 180deg, #EA580C, #F97316, #FB923C, #FDBA74, #EA580C)',
              boxShadow: c.orb,
            }}
          >
            <div
              style={{
                position: 'relative',
                borderRadius: '50%',
                overflow: 'hidden',
                width: 'clamp(200px, 22vw, 400px)',
                height: 'clamp(200px, 22vw, 400px)',
                flexShrink: 0,
                backgroundColor: '#000000',
                border: '1px solid rgba(249, 115, 22, 0.32)',
              }}
            >
              <HlsVideo />
            </div>
          </div>
        </div>

        {/* Right Column: Positives */}
        <div
          className="flex flex-col w-full"
          style={{
            gap: '12px',
          }}
        >
          {positives.map((text, i) => (
            <div
              key={`pos-${i}`}
              className="flex flex-col w-full"
              style={{
                gap: '12px',
                padding: 'clamp(12px, 0.97vw, 16px) clamp(14px, 1.25vw, 20px)',
                borderRadius: '18px',
                background: c.posBg,
                border: c.posBorder,
                boxShadow: c.posShadow,
              }}
            >
              <img
                src={CHECK_ICON}
                alt=""
                aria-hidden="true"
                style={{
                  width: 'clamp(16px, 1.25vw, 20px)',
                  height: 'auto',
                }}
              />
              <span
                style={{
                  fontSize: 'clamp(13px, 1.15vw, 17px)',
                  color: c.posText,
                  lineHeight: 1.4,
                  fontWeight: 500,
                }}
              >
                {text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
