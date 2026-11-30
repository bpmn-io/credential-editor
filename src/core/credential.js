import { buildConfig } from './config';
import { getVisibleProperties } from './form';

export const CREDENTIAL_REFERENCE_PREFIX = '=camunda.vars.env.';

export const CREDENTIAL_KIND = 'CREDENTIAL';

/**
 * @typedef { import('../host').ConfigurationTemplate } ConfigurationTemplate
 * @typedef { import('../host').ConfigurationInstance } ConfigurationInstance
 */

/**
 * The template's property schema, or an empty list if no template resolved.
 *
 * @param {ConfigurationTemplate|null} [configurationTemplate]
 *
 * @return {Array<Object>}
 */
export function getTemplateProperties(configurationTemplate) {
  return configurationTemplate?.properties || [];
}

/**
 * Build the value to store for a credential: the visible fields, mapped to
 * their bindings.
 *
 * @param {ConfigurationTemplate|null} configurationTemplate
 * @param {Object<string, string>} values
 *
 * @return {Object}
 */
export function buildCredentialValue(configurationTemplate, values) {
  const properties = getTemplateProperties(configurationTemplate);

  return buildConfig(getVisibleProperties(properties, values), values);
}

/**
 * Build the metadata to store next to a credential. Any save stamps the version
 * of the rendered template, so creating, editing and upgrading all bring the
 * credential up to the template embedded in the element template.
 *
 * @param {Object} options
 * @param {ConfigurationTemplate|null} options.configurationTemplate
 * @param {number} [options.configurationTemplateVersion] - version required by the binding
 * @param {ConfigurationInstance} [options.instance] - the credential being edited
 * @param {string} options.displayName
 *
 * @return {ConfigurationInstance['metadata']}
 */
export function buildCredentialMetadata(options) {
  const {
    configurationTemplate,
    configurationTemplateVersion,
    instance,
    displayName
  } = options;

  const stored = instance?.metadata;

  return {
    kind: CREDENTIAL_KIND,
    displayName,
    configurationTemplate: configurationTemplate?.id || stored?.configurationTemplate,
    configurationTemplateVersion: configurationTemplate?.version
      || configurationTemplateVersion
      || stored?.configurationTemplateVersion
      || 1
  };
}

/**
 * Suggest a credential name for an element: its name, or its ID if it has none.
 *
 * @param {Object} [element]
 *
 * @return {string}
 */
export function getSuggestedCredentialName(element) {
  const name = element?.businessObject?.name;

  if (name && name.trim()) {
    return name.trim();
  }

  return element?.id || '';
}

/**
 * Insert an instance, or replace the one of the same name.
 *
 * @param {ConfigurationInstance[]} instances
 * @param {ConfigurationInstance} instance
 *
 * @return {ConfigurationInstance[]}
 */
export function upsertInstance(instances, instance) {
  const existing = instances.some(({ name }) => name === instance.name);

  return existing
    ? instances.map(candidate => candidate.name === instance.name ? instance : candidate)
    : [ ...instances, instance ];
}
