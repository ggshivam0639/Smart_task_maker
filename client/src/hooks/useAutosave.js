import { useEffect, useRef, useState } from 'react';

/**
 * Debounced save with a flush on unmount, so text typed a moment before switching
 * notes or leaving the page is not lost.
 *
 * `value` and `savedValue` are compared as JSON: pass the normalised shape you send
 * to the server, or a trailing space will look like a change forever.
 */
export function useAutosave({ value, savedValue, onSave, delay = 800 }) {
  const [status, setStatus] = useState('idle');
  const onSaveRef = useRef(onSave);
  const valueRef = useRef(value);
  const valueKeyRef = useRef(JSON.stringify(value));
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);
  const queueRef = useRef(Promise.resolve());

  onSaveRef.current = onSave;
  valueRef.current = value;
  const valueKey = JSON.stringify(value);
  valueKeyRef.current = valueKey;
  const savedKey = JSON.stringify(savedValue);

  // Saves run one at a time through the queue, so an older request can never land
  // after a newer one and an unmount flush waits for whatever is already in flight.
  const enqueueSave = (key, snapshot) => {
    queueRef.current = queueRef.current.then(async () => {
      if (mountedRef.current) setStatus('saving');
      try {
        await onSaveRef.current(snapshot);
        if (valueKeyRef.current === key) {
          dirtyRef.current = false;
          if (mountedRef.current) setStatus('saved');
        } else {
          // Newer edits arrived while this save was in flight; keep them dirty.
          dirtyRef.current = true;
          if (mountedRef.current) {
            setStatus((current) => (current === 'saving' ? current : 'pending'));
          }
        }
      } catch {
        dirtyRef.current = true;
        if (mountedRef.current) setStatus('error');
      }
    });
  };

  useEffect(() => {
    if (valueKey === savedKey) {
      dirtyRef.current = false;
      return;
    }

    dirtyRef.current = true;
    setStatus('pending');

    const timer = setTimeout(() => {
      enqueueSave(valueKey, valueRef.current);
    }, delay);

    return () => clearTimeout(timer);
    // enqueueSave only touches refs and stable setters, so it needs no dependency.
  }, [valueKey, savedKey, delay]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dirtyRef.current) enqueueSave(valueKeyRef.current, valueRef.current);
    };
  }, []);

  return status;
}
