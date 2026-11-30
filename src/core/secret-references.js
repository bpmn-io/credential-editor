export const SECRET_REFERENCE_PREFIX = 'camunda.secrets.';

/**
 * A `camunda.secrets.<name>` occurrence. The name charset `[A-Za-z0-9_-]` mirrors
 * the engine's, so detection agrees with resolution: any occurrence in the value
 * is substituted at runtime, literal surroundings included.
 *
 * The reference must start at a token boundary, so it is not matched inside
 * another token: `foo.camunda.secrets.B` holds none, and
 * `camunda.secrets.camunda.secrets.B` holds the single reference
 * `camunda.secrets.camunda`.
 */
const SECRET_REFERENCE_PATTERN = /(?:^|[^A-Za-z0-9_.])(camunda\.secrets\.[A-Za-z0-9_-]+)/g;

/**
 * Whether a field is one where a `camunda.secrets.<name>` reference is expected,
 * i.e. not a `Dropdown` (its value is choice-constrained, not free text).
 *
 * @param {Object} field
 *
 * @return {boolean}
 */
export function isSecretField(field) {
  return !!field.secret && field.type !== 'Dropdown';
}

/**
 * Every complete `camunda.secrets.<name>` reference in the value, in order.
 *
 * @param {string} value
 *
 * @return {string[]}
 */
export function getSecretReferences(value) {
  return [ ...value.matchAll(SECRET_REFERENCE_PATTERN) ].map(match => match[1]);
}

/**
 * Whether a secret field's value holds no complete reference, i.e. is stored and
 * resolved as plain text. The bare prefix is reported as an incomplete reference
 * instead.
 *
 * @param {Object} field
 * @param {string} value
 *
 * @return {boolean}
 */
export function isPlainTextSecretValue(field, value) {
  return isSecretField(field)
    && typeof value === 'string'
    && value !== ''
    && value !== SECRET_REFERENCE_PREFIX
    && getSecretReferences(value).length === 0;
}

/**
 * Whether a secret field's value is the bare prefix, i.e. a reference without a
 * name. The engine stores it verbatim.
 *
 * @param {Object} field
 * @param {string} value
 *
 * @return {boolean}
 */
export function isIncompleteSecretReference(field, value) {
  return isSecretField(field)
    && typeof value === 'string'
    && value === SECRET_REFERENCE_PREFIX;
}

/**
 * The first reference in the value that does not exist, or `null` if there is
 * none or existence cannot be checked (`secretReferences` is not an array).
 *
 * @param {string} value
 * @param {string[]|null} secretReferences
 *
 * @return {string|null}
 */
export function getMissingSecretReference(value, secretReferences) {
  if (!Array.isArray(secretReferences) || typeof value !== 'string') {
    return null;
  }

  return getSecretReferences(value).find(reference => !secretReferences.includes(reference)) ?? null;
}
