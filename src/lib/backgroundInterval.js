// Browsers slow page timers in hidden tabs to as little as once a minute. Worker timers keep
// running, so alarms ring on time and shared rooms still see their host.
const WORKER_SOURCE = 'let id; onmessage = ({ data }) => { clearInterval(id); id = setInterval(() => postMessage(0), data); };';

export const startBackgroundInterval = (callback, delay) => {
  try {
    if (typeof Worker === 'undefined') throw new Error('Workers unavailable');
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    let fallback = null;
    worker.onmessage = () => callback();
    worker.onerror = () => { fallback ??= setInterval(callback, delay); };
    worker.postMessage(delay);
    return () => { worker.terminate(); clearInterval(fallback); };
  } catch {
    const id = setInterval(callback, delay);
    return () => clearInterval(id);
  }
};
