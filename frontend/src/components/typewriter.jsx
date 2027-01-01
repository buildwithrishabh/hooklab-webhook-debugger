import { useEffect, useState } from 'react';

const DEFAULT_PHRASES = [
  'Inspect webhook events',
  'Verify request signatures',
  'Replay failed deliveries',
  'Debug payloads in real time',
];

export function Typewriter({ phrases = DEFAULT_PHRASES, holdMs = 2600 }) {
  const [index, setIndex] = useState(0);
  const [swapping, setSwapping] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) return undefined;

    let swapTimer;
    const interval = window.setInterval(() => {
      setSwapping(true);
      swapTimer = window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % phrases.length);
        setSwapping(false);
      }, 220);
    }, holdMs);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(swapTimer);
    };
  }, [phrases, holdMs]);

  return (
    <div className={`hero-phrase ${swapping ? 'swapping' : ''}`} aria-live="off">
      <span className="hero-phrase-dot" aria-hidden="true">→</span>
      <span>{phrases[index]}</span>
      <span className="sr-only">{phrases.join('. ')}</span>
    </div>
  );
}
