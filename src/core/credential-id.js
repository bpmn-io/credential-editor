const FALLBACK = 'credential';

const RESERVED_NAMES = new Set([
  'null',
  'true',
  'false',
  'function',
  'if',
  'then',
  'else',
  'for',
  'between',
  'instance',
  'of',
  'not'
]);

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const MAX_NAME_LENGTH = 256;

/**
 * Derive the cluster-variable name a credential is stored under. It becomes the
 * FEEL handle (`=camunda.vars.env.<id>`) and is fixed once created, so it uses
 * lowercase snake case and starts with a letter or underscore.
 *
 * @param {string} displayName
 *
 * @return {string} empty if no ID can be derived
 */
export function toCredentialId(displayName) {
  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!slug) {
    return '';
  }

  return /^[a-z_]/.test(slug) ? slug : `${ FALLBACK }_${ slug }`;
}

/**
 * Create the random suffix that keeps credential IDs of equal display names apart.
 *
 * @return {string}
 */
export function generateCredentialIdSuffix() {
  return Math.random().toString(36).slice(2, 8).padEnd(6, '0');
}

/**
 * Derive a credential ID from a display name, made unique by the given suffix.
 *
 * @param {string} displayName
 * @param {string} suffix
 *
 * @return {string} empty if no ID can be derived
 */
export function toRandomCredentialId(displayName, suffix) {
  const credentialId = toCredentialId(displayName);

  return credentialId ? `${ credentialId }_${ suffix }` : '';
}

/**
 * Suggest a display name that is not taken by any existing credential, and the
 * ID to store it under.
 *
 * @param {string} displayName
 * @param {Array<{ metadata?: { displayName?: string } }>} existingCredentials
 * @param {string} suffix
 *
 * @return {{ displayName: string, credentialId: string }}
 */
export function getUniqueCredentialIdentity(displayName, existingCredentials = [], suffix) {
  const normalizedDisplayName = displayName.trim();

  const displayNames = new Set(
    existingCredentials.map(credential => credential.metadata?.displayName?.trim())
  );

  let uniqueDisplayName = normalizedDisplayName;

  for (let index = 2; displayNames.has(uniqueDisplayName); index++) {
    uniqueDisplayName = `${ normalizedDisplayName } ${ index }`;
  }

  return {
    displayName: uniqueDisplayName,
    credentialId: toRandomCredentialId(uniqueDisplayName, suffix)
  };
}

/**
 * Validate a credential ID against cluster-variable naming rules.
 *
 * @param {string} credentialId
 *
 * @return {string|null} error message, if invalid
 */
export function getCredentialIdError(credentialId) {
  if (!credentialId) {
    return 'Credential ID is required.';
  }

  if (credentialId.length > MAX_NAME_LENGTH) {
    return `Credential ID must be at most ${ MAX_NAME_LENGTH } characters.`;
  }

  if (!NAME_PATTERN.test(credentialId)) {
    return 'Credential ID must contain only letters, numbers, and underscores, and must not start with a number.';
  }

  if (RESERVED_NAMES.has(credentialId)) {
    return 'Credential ID must not be a reserved literal or keyword.';
  }

  return null;
}
