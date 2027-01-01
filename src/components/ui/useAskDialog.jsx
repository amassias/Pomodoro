import { useCallback, useEffect, useRef, useState } from 'react';
import AskDialog from './AskDialog';

// Replaces window.confirm and window.prompt, which the iOS shell does not show.
// `ask` resolves to true/false, or to the typed text/null when `input` is given.
export const useAskDialog = () => {
  const [request, setRequest] = useState(null);
  const resolveRef = useRef(null);
  const answer = useCallback((value) => {
    setRequest(null);
    resolveRef.current?.(value);
    resolveRef.current = null;
  }, []);
  const ask = useCallback((options) => new Promise((resolve) => {
    resolveRef.current?.(options.input ? null : false);
    resolveRef.current = resolve;
    setRequest(options);
  }), []);
  useEffect(() => () => { resolveRef.current?.(null); }, []);
  return { ask, askDialog: request ? <AskDialog {...request} onAnswer={answer} /> : null };
};
