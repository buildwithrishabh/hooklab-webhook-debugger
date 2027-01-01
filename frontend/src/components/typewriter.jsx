import { useEffect, useState } from 'react';

const DEFAULT_PHRASES = [
  'Inspect webhook events',
  'Verify request signatures',
  'Replay failed deliveries',
  'Debug payloads in real time',
];

export function Typewriter({
  phrases = DEFAULT_PHRASES,
  typeSpeed = 52,
  deleteSpeed = 28,
  holdMs = 2200,
  gapMs = 360,
}) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [text, setText] = useState(phrases[0]);
  const [deleting, setDeleting] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) {
      setReduced(true);
      setText(phrases[0]);
      return undefined;
    }

    // Start typing from empty on first mount so user sees the smooth reveal
    setText('');
    setPhraseIndex(0);
    setDeleting(false);
    return undefined;
  }, [phrases]);

  useEffect(() => {
    if (reduced) return undefined;

    const current = phrases[phraseIndex];
    let delay = deleting ? deleteSpeed : typeSpeed;

    if (!deleting && text === current) {
      delay = holdMs;
      const timer = window.setTimeout(() => setDeleting(true), delay);
      return () => window.clearTimeout(timer);
    }

    if (deleting && text === '') {
      const timer = window.setTimeout(() => {
        setDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % phrases.length);
      }, gapMs);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      setText((prev) =>
        deleting ? current.slice(0, prev.length - 1) : current.slice(0, prev.length + 1)
      );
    }, delay);

    return () => window.clearTimeout(timer);
  }, [text, deleting, phraseIndex, phrases, typeSpeed, deleteSpeed, holdMs, gapMs, reduced]);

  return (
    <div className="typewriter-line" aria-live="off">
      <span className="typewriter-prefix">&gt;</span>
      <span className="typewriter-text">{text}</span>
      {!reduced && <span className="typewriter-cursor" aria-hidden="true" />}
      <span className="sr-only">{phrases.join('. ')}</span>
    </div>
  );
}
