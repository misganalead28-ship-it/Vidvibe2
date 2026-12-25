import { useEffect, useRef, useState, type CSSProperties } from 'react';

const LETTERS = ['V', 'i', 'd', 'V', 'i', 'b', 'e'];

export function SplashScreen({ onDone }: { onDone?: () => void }) {
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const endTimer = window.setTimeout(() => setFading(true), reduced ? 2000 : 3400);
    return () => window.clearTimeout(endTimer);
  }, []);

  useEffect(() => {
    if (!fading) return;
    const removeTimer = window.setTimeout(() => {
      setGone(true);
      onDoneRef.current?.();
    }, 600);
    return () => window.clearTimeout(removeTimer);
  }, [fading]);

  if (gone) return null;

  return (
    <div
      className={`vv-splash${fading ? ' vv-splash-out' : ''}`}
      onClick={() => setFading(true)}
      role="button"
      aria-label="Skip intro"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') setFading(true);
      }}
    >
      <main className="vv-stage">
        <div className="vv-stack">
          <div className="vv-mark">
            <div className="vv-bloom" aria-hidden="true" />
            <div className="vv-halo" aria-hidden="true" />
            <div className="vv-float">
              <img
                src="/assets/aistudio/Gemini_Generated_Image_1a2424d9204cf090_b3e23ea9.png"
                width={640}
                height={640}
                alt="VidVibe — golden V mark"
                className="w-full h-auto object-contain"
              />
              <div className="vv-sheen" aria-hidden="true">
                <span />
              </div>
            </div>
          </div>

          <h1 className="vv-wordmark" aria-label="VidVibe">
            {LETTERS.map((letter, idx) => (
              <span
                key={idx}
                className="vv-l"
                style={{ '--i': idx } as CSSProperties}
                aria-hidden="true"
              >
                {letter}
              </span>
            ))}
          </h1>

          <div className="vv-rule" aria-hidden="true" />

          <p className="vv-byline">
            <span className="vv-part vv-by">By</span>
            <span className="vv-part vv-name">Misgana Tesfaye</span>
            <span className="vv-part vv-eth">(የአለታ ልጅ)</span>
          </p>
        </div>
      </main>
    </div>
  );
}
