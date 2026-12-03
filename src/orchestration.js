import { toFieldValues } from './core/config';

import {
  buildCredentialMetadata,
  buildCredentialValue
} from './core/credential';

/**
 * @typedef { import('./host').CredentialHost } CredentialHost
 * @typedef { import('./host').ConfigurationInstance } ConfigurationInstance
 * @typedef { import('./host').ConfigurationTemplate } ConfigurationTemplate
 *
 * @typedef { {
 *   element?: Object,
 *   property?: Object,
 *   instance?: ConfigurationInstance,
 *   configurationTemplate: string,
 *   configurationTemplateVersion?: number
 * } } ChooserEvent
 */

/**
 * Resolve the configuration template a chooser event asks for. Prefers the
 * requested version and falls back to the latest.
 *
 * @param { { get: (id: string, version?: number) => ConfigurationTemplate|null } } configurationTemplates
 * @param {ChooserEvent} event
 *
 * @return {ConfigurationTemplate|null}
 */
export function resolveConfigurationTemplate(configurationTemplates, event) {
  const {
    configurationTemplate,
    configurationTemplateVersion
  } = event;

  return configurationTemplates.get(configurationTemplate, configurationTemplateVersion)
    || configurationTemplates.get(configurationTemplate);
}

/**
 * Read the stored value of a credential as form values.
 *
 * @param {CredentialHost} host
 * @param {ConfigurationInstance|undefined} instance
 * @param {Array<Object>} properties
 *
 * @return {Promise<Object<string, string>>}
 */
export async function loadCredentialValues(host, instance, properties) {
  if (!instance) {
    return {};
  }

  const { value } = await host.getCredential(instance.name);

  return toFieldValues(properties, value);
}

/**
 * List existing secret references, if the template has secret fields and the
 * host can list them.
 *
 * @param {CredentialHost} host
 * @param {Array<Object>} properties
 *
 * @return {Promise<string[]|null>}
 */
export async function loadSecretReferences(host, properties) {
  if (!host.getSecretReferences || !properties.some(property => property.secret === true)) {
    return null;
  }

  return host.getSecretReferences(properties);
}

/**
 * Write a credential through the host.
 *
 * @param { {
 *   host: CredentialHost,
 *   mode: 'create'|'edit'|'upgrade',
 *   event: ChooserEvent,
 *   configurationTemplate: ConfigurationTemplate|null,
 *   result: { displayName: string, name: string, values: Object<string, string> }
 * } } options
 *
 * @return {Promise<ConfigurationInstance>} the credential as written
 */
export async function writeCredential(options) {
  const {
    host,
    mode,
    event,
    configurationTemplate,
    result
  } = options;

  if (!configurationTemplate) {
    throw new Error('The configuration template of this credential is not available.');
  }

  const credential = {
    name: result.name,
    value: buildCredentialValue(configurationTemplate, result.values),
    metadata: buildCredentialMetadata({
      configurationTemplate,
      configurationTemplateVersion: event.configurationTemplateVersion,
      instance: event.instance,
      displayName: result.displayName
    })
  };

  if (mode === 'create') {
    await host.createCredential(credential);
  } else {
    await host.updateCredential(credential);
  }

  return {
    name: credential.name,
    metadata: credential.metadata
  };
}

/**
 * Attach the icon of the instance's configuration template, so the chooser can
 * show it.
 *
 * @param { { get: (id: string, version?: number) => ConfigurationTemplate|null } } configurationTemplates
 * @param {ConfigurationInstance} instance
 *
 * @return {ConfigurationInstance}
 */
export function withTemplateIcon(configurationTemplates, instance) {
  const { metadata } = instance;

  const template = configurationTemplates.get(
    metadata.configurationTemplate,
    metadata.configurationTemplateVersion
  );

  return template?.icon?.contents
    ? { ...instance, icon: template.icon.contents }
    : instance;
}
