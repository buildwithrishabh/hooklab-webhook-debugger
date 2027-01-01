import { useEffect, useState } from 'react';
import { ArrowDownLeft, Check, Fingerprint, FileJson2, Send } from 'lucide-react';

const LIFECYCLE_STAGES = [
  {
    id: 'received',
    step: '01',
    title: 'REQUEST RECEIVED',
    detail: 'POST /hooks/stripe-billing',
    meta: '342 B · 18 ms',
    status: 'captured',
    icon: ArrowDownLeft,
  },
  {
    id: 'verified',
    step: '02',
    title: 'SIGNATURE VERIFIED',
    detail: 'HMAC-SHA256',
    meta: 'x-hooklab-signature',
    status: 'valid',
    icon: Fingerprint,
  },
  {
    id: 'inspected',
    step: '03',
    title: 'PAYLOAD INSPECTED',
    detail: 'application/json',
    meta: '2 rules passed',
    status: 'valid',
    icon: FileJson2,
  },
  {
    id: 'delivered',
    step: '04',
    title: 'DELIVERY COMPLETED',
    detail: 'HTTP 200',
    meta: 'Attempt 1/3 · 142 ms',
    status: 'succeeded',
    icon: Send,
  },
];

export function HeroNetwork() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setActiveIndex(LIFECYCLE_STAGES.length - 1);
      return undefined;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % LIFECYCLE_STAGES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [paused]);

  const progressPct = ((activeIndex + 1) / LIFECYCLE_STAGES.length) * 100;

  return (
    <div
      className="hero-network"
      aria-label="Webhook event lifecycle timeline"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="hero-timeline-shell">
        <div className="hero-timeline-head">
          <span className="hero-timeline-kicker">
            <span className="live-dot" aria-hidden="true" />
            WEBHOOK LIFECYCLE
          </span>
          <span className="hero-timeline-id">evt_65f2a1c</span>
        </div>

        <div className="hero-timeline" role="list">
          <div className="timeline-spine" aria-hidden="true">
            <div className="timeline-spine-fill" style={{ height: `${progressPct}%` }} />
          </div>

          {LIFECYCLE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isComplete = idx < activeIndex;
            const isActive = idx === activeIndex;
            const state = isActive ? 'active' : isComplete ? 'complete' : 'pending';

            return (
              <button
                type="button"
                role="listitem"
                key={stage.id}
                className={`ht-stage ${state}`}
                onClick={() => setActiveIndex(idx)}
                onFocus={() => {
                  setPaused(true);
                  setActiveIndex(idx);
                }}
              >
                <span className="ht-node" aria-hidden="true">
                  {isComplete ? <Check size={12} strokeWidth={2.5} /> : <Icon size={12} />}
                </span>

                <span className="ht-body">
                  <span className="ht-top">
                    <span className="ht-title">{stage.title}</span>
                    <span className="ht-step">{stage.step}</span>
                  </span>
                  <code className="ht-detail">{stage.detail}</code>
                  <span className="ht-meta">{stage.meta}</span>
                </span>

                <span className={`ht-dot ${isActive || isComplete ? 'ok' : ''}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="hero-timeline-foot">
          <span>{LIFECYCLE_STAGES[activeIndex].status}</span>
          <span>
            {activeIndex + 1} / {LIFECYCLE_STAGES.length} stages
          </span>
        </div>
      </div>
    </div>
  );
}
