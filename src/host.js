/**
 * The contract between this library and the application embedding it.
 *
 * The application owns persistence, connection and authorization. It reads and
 * writes credentials through a {@link CredentialHost}, and it feeds the list of
 * available credentials, availability and permissions into the
 * `configurationInstances` service of `bpmn-js-element-templates`.
 *
 * @typedef { {
 *   name: string,
 *   metadata: {
 *     kind: string,
 *     displayName?: string,
 *     configurationTemplate: string,
 *     configurationTemplateVersion?: number
 *   },
 *   icon?: string
 * } } ConfigurationInstance
 *
 * @typedef { {
 *   id: string,
 *   name?: string,
 *   version?: number,
 *   icon?: { contents: string },
 *   groups?: Array<{ id: string, label: string }>,
 *   properties?: Array<Object>
 * } } ConfigurationTemplate
 *
 * @typedef { {
 *   name: string,
 *   value: Object,
 *   metadata: ConfigurationInstance['metadata']
 * } } CredentialPayload
 *
 * @typedef { Object } CredentialHost
 *
 * @property { (name: string) => Promise<{ value: Object|string|null }> } getCredential
 *   Read the stored value of a credential, to edit it. A failure leaves the
 *   editor with the template defaults.
 *
 * @property { (credential: CredentialPayload) => Promise<void> } createCredential
 *   Persist a new credential. Reject with an `Error` carrying a user-facing
 *   message to keep the editor open and show it.
 *
 * @property { (credential: CredentialPayload) => Promise<void> } updateCredential
 *   Persist changes to an existing credential. Rejects like `createCredential`.
 *
 * @property { (properties: Array<Object>) => Promise<string[]|null> } [getSecretReferences]
 *   List existing `camunda.secrets.<name>` references, to suggest them and flag
 *   missing ones. Resolve with `null` if they cannot be listed; no existence
 *   check is made then.
 */

export {};
