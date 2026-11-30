import { useEffect, useState } from 'react';

/**
 * Lag a value behind until it has been stable for the given time.
 *
 * @template T
 *
 * @param {T} value
 * @param {number} [delay]
 *
 * @return {T}
 */
export default function useDebouncedValue(value, delay = 300) {
  const [ debounced, setDebounced ] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delay);

    return () => clearTimeout(timeout);
  }, [ value, delay ]);

  return debounced;
}
