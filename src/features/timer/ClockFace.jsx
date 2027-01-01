import { useLayoutEffect, useRef } from 'react';
import './ClockFace.css';

const format = value => String(Math.max(0, Number(value) || 0)).padStart(2, '0');

// Number Flow-style reels. The outgoing digit is decorative so the timer
// always exposes exactly one current mm:ss value, even mid-transition.
function Reel({ digit }) {
  const previous = useRef(digit);
  const strip = useRef(null);

  useLayoutEffect(() => {
    const node = strip.current;
    const outgoing = previous.current;
    previous.current = digit;
    if (outgoing === digit || !node.animate ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    node.dataset.outgoing = outgoing;
    const roll = node.animate(
      [{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }],
      { duration: 300, easing: 'cubic-bezier(.2,.8,.25,1)' }
    );
    return () => roll.cancel();
  }, [digit]);

  return <span className="clock-digit"><span ref={strip}>{digit}</span></span>;
}

export default function ClockFace({ minutes, seconds }) {
  const time = `${format(minutes)}:${format(seconds)}`;
  return (
    <div className="time-display" role="timer" aria-label={time}>
      {Array.from(time, (digit, index) => {
        const place = time.length - index;
        return digit === ':'
          ? <span key={place} aria-hidden="true">:</span>
          : <Reel key={place} digit={digit} />;
      })}
    </div>
  );
}
