import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * @typedef { import('../host').CredentialValidation } CredentialValidation
 */

const CHECKING = { status: 'checking' };

/**
 * Validate a draft once it has been stable for the given time.
 *
 * One check runs at a time. A draft that settles meanwhile is checked once the
 * running check returns, if it has not changed since it settled. An answer
 * counts only for the draft it was asked for.
 *
 * @template T
 *
 * @param {((draft: T) => Promise<CredentialValidation|null>)|undefined} validate
 * @param {string|null} key identifies the draft; `null` if there is nothing to check
 * @param {T} draft
 * @param {number} delay
 *
 * @return {CredentialValidation|{ status: 'checking' }|null} the verdict on the current
 *   draft, `checking` while there is none yet, `null` if the draft is not checked or
 *   the check said nothing
 */
export default function useValidation(validate, key, draft, delay) {
  const [ answer, setAnswer ] = useState(null);

  // checks are scheduled per key, but must send the latest draft
  const latest = useRef({});

  useLayoutEffect(() => {
    latest.current = { validate, key, draft };
  });

  const requestedKey = useRef(null);
  const running = useRef(false);

  // the draft that settled while a check was running
  const pendingKey = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    if (running.current) {
      pendingKey.current = latest.current.key;

      return;
    }

    running.current = true;

    // a draft that changed after settling waits for its own delay
    const settledMeanwhile = () => pendingKey.current !== null && pendingKey.current === latest.current.key;

    do {
      pendingKey.current = null;

      const { validate, key, draft } = latest.current;

      // nothing to check, or already checked
      if (!validate || key === null || key === requestedKey.current) {
        break;
      }

      requestedKey.current = key;

      const validation = await Promise.resolve()
        .then(() => validate(draft))
        .then(toValidation, () => null);

      if (!mounted.current) {
        break;
      }

      setAnswer({ key, validation });
    } while (settledMeanwhile());

    running.current = false;
  }, []);

  const enabled = !!validate;

  useEffect(() => {
    if (!enabled || key === null) {
      return;
    }

    const timeout = setTimeout(check, delay);

    return () => clearTimeout(timeout);
  }, [ enabled, key, delay, check ]);

  if (answer && answer.key === key) {
    return answer.validation;
  }

  return key === null ? null : CHECKING;
}

/**
 * @param {unknown} validation
 *
 * @return {CredentialValidation|null}
 */
function toValidation(validation) {
  const status = validation?.status;

  if (status !== 'ok' && status !== 'failed') {
    return null;
  }

  return {
    status,
    message: typeof validation.message === 'string' ? validation.message : ''
  };
}
