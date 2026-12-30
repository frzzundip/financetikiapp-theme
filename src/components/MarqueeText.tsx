import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MarqueeTextProps {
  children: ReactNode;
  className?: string;
  title?: string;
  /** Scroll speed in pixels per second (gentle, easy to read). Defaults to 30. */
  speedPxPerSec?: number;
  /** Pause duration at start/end in milliseconds. Defaults to 2200ms. */
  pauseMs?: number;
}

/**
 * Displays text normally when it fits its container.
 * When text would overflow, gently scrolls horizontally with comfortable pauses
 * at both the start and end so no text is ever cut off with "...".
 */
export function MarqueeText({
  children,
  className = '',
  title,
  speedPxPerSec = 30,
  pauseMs = 2200,
}: MarqueeTextProps) {
  const outerRef = useRef<HTMLSpanElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const measure = () => {
      const diff = Math.ceil(inner.scrollWidth - outer.clientWidth);
      setOverflowPx(diff > 3 ? diff + 8 : 0);
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(outer);
    ro?.observe(inner);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }

    return () => {
      ro?.disconnect();
    };
  }, [children]);

  const scrollDurationSec = overflowPx > 0 ? Math.max(2.4, overflowPx / speedPxPerSec) : 0;
  const pauseSec = pauseMs / 1000;
  // Total cycle: pause at start + scroll forward + pause at end + gentle return + tiny settle
  const totalSec =
    overflowPx > 0 ? pauseSec + scrollDurationSec + pauseSec + Math.max(1.2, scrollDurationSec * 0.45) : 0;

  return (
    <span
      ref={outerRef}
      title={title}
      className={`tiki-marquee-outer block min-w-0 max-w-full overflow-hidden whitespace-nowrap align-middle ${className}`}
    >
      <span
        ref={innerRef}
        className={`tiki-marquee-inner inline-block whitespace-nowrap ${
          overflowPx > 0 ? 'tiki-marquee-active' : ''
        }`}
        style={
          overflowPx > 0
            ? ({
                '--tiki-marquee-shift': `-${overflowPx}px`,
                '--tiki-marquee-duration': `${totalSec.toFixed(2)}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {children}
      </span>
    </span>
  );
}
