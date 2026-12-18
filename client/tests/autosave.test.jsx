import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAutosave } from '../src/hooks/useAutosave.js';

function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flush() {
  await act(async () => {
    for (let index = 0; index < 6; index += 1) {
      await Promise.resolve();
    }
  });
}

describe('useAutosave', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('serialises saves and stays pending when edits arrive mid-flight', async () => {
    vi.useFakeTimers();
    const first = deferred();
    const calls = [];
    const onSave = vi.fn((value) => {
      calls.push(value.text);
      return calls.length === 1 ? first.promise : Promise.resolve();
    });
    const { result, rerender } = renderHook(
      ({ value, savedValue }) => useAutosave({ value, savedValue, onSave, delay: 100 }),
      { initialProps: { value: { text: 'a' }, savedValue: { text: '' } } },
    );

    expect(result.current).toBe('pending');
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['a']);
    expect(result.current).toBe('saving');

    // Type more while the first save is still in flight.
    rerender({ value: { text: 'ab' }, savedValue: { text: '' } });
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    // The second save waits for the first request to finish.
    expect(onSave).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve();
      await first.promise;
    });
    await flush();
    expect(calls).toEqual(['a', 'ab']);
    expect(result.current).toBe('saved');
  });

  it('flushes the latest value on unmount only after an in-flight save resolves', async () => {
    vi.useFakeTimers();
    const first = deferred();
    const calls = [];
    const onSave = vi.fn((value) => {
      calls.push(value.text);
      return calls.length === 1 ? first.promise : Promise.resolve();
    });
    const { rerender, unmount } = renderHook(
      ({ value, savedValue }) => useAutosave({ value, savedValue, onSave, delay: 100 }),
      { initialProps: { value: { text: 'a' }, savedValue: { text: '' } } },
    );

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(calls).toEqual(['a']);

    rerender({ value: { text: 'ab' }, savedValue: { text: '' } });
    unmount();
    // Unmount flush waits behind the in-flight request rather than racing it.
    expect(onSave).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve();
      await first.promise;
    });
    await flush();
    expect(calls).toEqual(['a', 'ab']);
  });
});
