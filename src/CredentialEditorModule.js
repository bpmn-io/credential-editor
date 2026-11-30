import { createRoot } from 'react-dom/client';

import { TooltipProvider } from '@camunda/design-system';

import CredentialEditor from './ui/CredentialEditor';

import {
  buildCredentialMetadata,
  buildCredentialValue,
  getSuggestedCredentialName,
  getTemplateProperties,
  upsertInstance
} from './core/credential';

import { getInitialFieldValues } from './core/form';

import { toFieldValues } from './core/config';

/**
 * @typedef { import('./host').CredentialHost } CredentialHost
 * @typedef { import('./host').ConfigurationInstance } ConfigurationInstance
 */

/**
 * Creates, edits and upgrades credentials in response to the chooser of
 * `bpmn-js-element-templates` asking for it.
 *
 * Listens to `configuration.create`, `configuration.edit` and
 * `configuration.upgrade`, opens the editor, writes through the
 * {@link CredentialHost} and reports back via `configuration.created`.
 * Fires `credentialEditor.saved` with `{ mode, instance }` whenever a
 * credential was written, so the host can refresh what it feeds into
 * `configurationInstances`.
 *
 * Supply the host through the `credentialEditor` configuration, or later
 * via {@link CredentialEditorService#setHost}.
 */
export class CredentialEditorService {

  constructor(config, eventBus, configurationInstances, configurationTemplates) {
    this._eventBus = eventBus;
    this._configurationInstances = configurationInstances;
    this._configurationTemplates = configurationTemplates;

    /** @type {CredentialHost|null} */
    this._host = config?.host || null;

    this._session = null;

    [ 'create', 'edit', 'upgrade' ].forEach(mode => {
      eventBus.on(`configuration.${ mode }`, event => {
        this.open(mode, event).catch(error => eventBus.fire('credentialEditor.error', { error }));
      });
    });

    eventBus.on('diagram.destroy', () => this.close());
  }

  /**
   * Set the host that reads and writes credentials.
   *
   * @param {CredentialHost|null} host
   */
  setHost(host) {
    this._host = host;
  }

  /**
   * Whether the editor is open.
   *
   * @return {boolean}
   */
  isOpen() {
    return !!this._session;
  }

  /**
   * Open the editor.
   *
   * @param {'create'|'edit'|'upgrade'} mode
   * @param { {
   *   element?: Object,
   *   property?: Object,
   *   instance?: ConfigurationInstance,
   *   configurationTemplate: string,
   *   configurationTemplateVersion?: number
   * } } event - the chooser event asking for the editor
   */
  async open(mode, event) {
    this.close();

    const host = this._host;

    if (!host) {
      throw new Error('no credential host configured');
    }

    const {
      element,
      instance
    } = event;

    const configurationTemplate = this._getConfigurationTemplate(event);

    const properties = getTemplateProperties(configurationTemplate);

    const defaultValues = getInitialFieldValues(properties);

    const container = document.createElement('div');

    document.body.appendChild(container);

    const session = this._session = {
      event,
      root: createRoot(container),
      container,
      state: {
        mode,
        configurationTemplate,
        existingCredentials: this._configurationInstances.getSelectableInstances(),
        initialValues: defaultValues,
        loading: mode !== 'create' && !!instance,
        secretReferences: null,
        displayName: mode === 'create'
          ? getSuggestedCredentialName(element)
          : instance?.metadata?.displayName || '',
        credentialName: mode === 'create' ? null : instance?.name || null
      }
    };

    this._render();

    const [ storedValues, secretReferences ] = await Promise.all([
      this._loadValues(host, mode, instance, properties),
      this._loadSecretReferences(host, properties)
    ]);

    this._update(session, {
      initialValues: { ...defaultValues, ...storedValues },
      loading: false,
      secretReferences
    });
  }

  /**
   * Close the editor, discarding unsaved input.
   */
  close() {
    const session = this._session;

    if (!session) {
      return;
    }

    this._session = null;

    session.root.unmount();
    session.container.remove();
  }

  _getConfigurationTemplate(event) {
    const {
      configurationTemplate,
      configurationTemplateVersion
    } = event;

    return this._configurationTemplates.get(configurationTemplate, configurationTemplateVersion)
      || this._configurationTemplates.get(configurationTemplate);
  }

  async _loadValues(host, mode, instance, properties) {
    if (mode === 'create' || !instance) {
      return {};
    }

    try {
      const { value } = await host.getCredential(instance.name);

      return toFieldValues(properties, value);
    } catch (error) {
      this._eventBus.fire('credentialEditor.error', { error });

      return {};
    }
  }

  async _loadSecretReferences(host, properties) {
    if (!host.getSecretReferences || !properties.some(property => property.secret === true)) {
      return null;
    }

    try {
      return await host.getSecretReferences(properties);
    } catch (error) {
      this._eventBus.fire('credentialEditor.error', { error });

      return null;
    }
  }

  async _save(session, { displayName, name, values }) {
    const host = this._host;

    const {
      mode,
      configurationTemplate
    } = session.state;

    const {
      element,
      property,
      instance,
      configurationTemplateVersion
    } = session.event;

    const credential = {
      name,
      value: buildCredentialValue(configurationTemplate, values),
      metadata: buildCredentialMetadata({
        configurationTemplate,
        configurationTemplateVersion,
        instance,
        displayName
      })
    };

    if (mode === 'create') {
      await host.createCredential(credential);
    } else {
      await host.updateCredential(credential);
    }

    const saved = this._withIcon({ name, metadata: credential.metadata });

    this._configurationInstances.setState({
      selectableInstances: upsertInstance(this._configurationInstances.getSelectableInstances(), saved)
    });

    this.close();

    this._eventBus.fire('credentialEditor.saved', { mode, instance: saved });

    if (mode === 'create') {
      this._eventBus.fire('configuration.created', { element, property, instance: saved });
    }
  }

  _withIcon(instance) {
    const { metadata } = instance;

    const template = this._configurationTemplates.get(
      metadata.configurationTemplate,
      metadata.configurationTemplateVersion
    );

    return template?.icon?.contents
      ? { ...instance, icon: template.icon.contents }
      : instance;
  }

  _update(session, updates) {
    if (this._session !== session) {
      return;
    }

    session.state = { ...session.state, ...updates };

    this._render();
  }

  _render() {
    const session = this._session;

    session.root.render(
      <TooltipProvider>
        <CredentialEditor
          { ...session.state }
          onSubmit={ result => this._save(session, result) }
          onClose={ () => this.close() }
        />
      </TooltipProvider>
    );
  }
}

CredentialEditorService.$inject = [
  'config.credentialEditor',
  'eventBus',
  'configurationInstances',
  'configurationTemplates'
];

export default {
  __init__: [ 'credentialEditor' ],
  credentialEditor: [ 'type', CredentialEditorService ]
};
