import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import CredentialEditor from './ui/CredentialEditor';

import {
  getSuggestedCredentialName,
  getTemplateProperties,
  upsertInstance
} from './core/credential';

import { getInitialFieldValues } from './core/form';

import {
  loadCredentialValues,
  loadSecretReferences,
  resolveConfigurationTemplate,
  validateCredential,
  withTemplateIcon,
  writeCredential
} from './orchestration';

/**
 * @typedef { import('./host').CredentialHost } CredentialHost
 * @typedef { import('./host').ConfigurationInstance } ConfigurationInstance
 */

/**
 * Creates, edits and upgrades credentials when the credential chooser of
 * `bpmn-js-element-templates` asks for it.
 *
 * Renders nothing until the chooser fires `configuration.create`,
 * `configuration.edit` or `configuration.upgrade`. It then renders the editor,
 * writes through the host, and reports back with `configuration.created` so the
 * chooser selects a new credential.
 *
 * Render it once, below a `TooltipProvider` of the design system. It renders
 * nothing, and listens to nothing, if the modeler has no element templates.
 *
 * @param { {
 *   injector: Object,
 *   host: CredentialHost|null,
 *   onSaved?: (event: { mode: 'create'|'edit'|'upgrade', instance: ConfigurationInstance }) => void,
 *   onError?: (error: Error) => void,
 *   onOpenChange?: (open: boolean) => void
 * } } props
 *
 * `injector` is the injector of the bpmn-js modeler. `onSaved` is called after
 * a credential was written, so the host can refresh what it feeds into
 * `configurationInstances`. `onError` is called if the editor could not open or
 * stored data could not be loaded. `onOpenChange` is called with `true` when the
 * editor opens and with `false` once it closed, to tie what has to live as long
 * as the editor (e.g. keyboard handling) to it.
 */
export default function CredentialEditorController(props) {
  const {
    injector,
    host,
    onSaved,
    onError,
    onOpenChange
  } = props;

  const [ session, setSession ] = useState(null);

  // handlers are registered once per injector, but must see the latest props
  const latest = useRef({});

  useLayoutEffect(() => {
    latest.current = { host, onSaved, onError, onOpenChange };
  });

  const sessionId = useRef(0);

  const close = useCallback(() => {
    sessionId.current++;

    setSession(null);
  }, []);

  useEffect(() => {
    const eventBus = injector.get('eventBus', false);
    const configurationInstances = injector.get('configurationInstances', false);
    const configurationTemplates = injector.get('configurationTemplates', false);

    // without element templates there is no chooser to serve
    if (!eventBus || !configurationInstances || !configurationTemplates) {
      return;
    }

    const reportError = error => latest.current.onError?.(error);

    const open = async (mode, event) => {
      const { host } = latest.current;

      if (!host) {
        reportError(new Error('no credential host configured'));

        return;
      }

      const configurationTemplate = resolveConfigurationTemplate(configurationTemplates, event);

      if (!configurationTemplate) {
        return;
      }

      const id = ++sessionId.current;

      const properties = getTemplateProperties(configurationTemplate);

      const defaultValues = getInitialFieldValues(properties);

      const { element, instance } = event;

      const stored = mode !== 'create' && !!instance;

      setSession({
        id,
        mode,
        event,
        configurationTemplate,
        existingCredentials: configurationInstances.getSelectableInstances(),
        initialValues: defaultValues,
        loading: stored,
        secretReferences: null,
        displayName: mode === 'create'
          ? getSuggestedCredentialName(element)
          : instance?.metadata?.displayName || '',
        credentialName: mode === 'create' ? null : instance?.name || null
      });

      const [ storedValues, secretReferences ] = await Promise.all([
        (stored ? loadCredentialValues(host, instance, properties) : Promise.resolve({})).catch(error => {
          reportError(error);

          return null;
        }),
        loadSecretReferences(host, properties).catch(error => {
          reportError(error);

          return null;
        })
      ]);

      // saving defaults over a credential that could not be read would overwrite it
      if (!storedValues) {
        setSession(current => current?.id === id ? null : current);

        return;
      }

      setSession(current => current?.id === id
        ? {
          ...current,
          initialValues: { ...defaultValues, ...storedValues },
          loading: false,
          secretReferences
        }
        : current
      );
    };

    const listeners = {
      'configuration.create': event => open('create', event),
      'configuration.edit': event => open('edit', event),
      'configuration.upgrade': event => open('upgrade', event),
      'diagram.destroy': close
    };

    Object.entries(listeners).forEach(([ name, listener ]) => eventBus.on(name, listener));

    return () => {
      Object.entries(listeners).forEach(([ name, listener ]) => eventBus.off(name, listener));

      close();
    };
  }, [ injector ]);

  const isOpen = !!session;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    latest.current.onOpenChange?.(true);

    return () => latest.current.onOpenChange?.(false);
  }, [ isOpen ]);

  if (!session) {
    return null;
  }

  const handleSubmit = async result => {
    const { host, onSaved } = latest.current;

    const {
      mode,
      event,
      configurationTemplate
    } = session;

    const configurationInstances = injector.get('configurationInstances');
    const configurationTemplates = injector.get('configurationTemplates');
    const eventBus = injector.get('eventBus');

    const written = await writeCredential({ host, mode, event, configurationTemplate, result });

    const instance = withTemplateIcon(configurationTemplates, written);

    configurationInstances.setState({
      selectableInstances: upsertInstance(configurationInstances.getSelectableInstances(), instance)
    });

    close();

    onSaved?.({ mode, instance });

    if (mode === 'create') {
      eventBus.fire('configuration.created', {
        element: event.element,
        property: event.property,
        instance
      });
    }
  };

  const handleValidate = async result => {
    const { host } = latest.current;

    const {
      event,
      configurationTemplate
    } = session;

    if (!host) {
      return null;
    }

    const validation = await validateCredential({ host, event, configurationTemplate, result });

    // a replaced host may connect elsewhere; its verdict says nothing about the new one
    return latest.current.host === host ? validation : null;
  };

  const {
    mode,
    configurationTemplate,
    existingCredentials,
    initialValues,
    loading,
    secretReferences,
    displayName,
    credentialName
  } = session;

  return (
    <CredentialEditor
      mode={ mode }
      configurationTemplate={ configurationTemplate }
      existingCredentials={ existingCredentials }
      initialValues={ initialValues }
      loading={ loading }
      secretReferences={ secretReferences }
      displayName={ displayName }
      credentialName={ credentialName }
      onSubmit={ handleSubmit }
      onValidate={ host?.validateCredential ? handleValidate : undefined }
      onClose={ close }
    />
  );
}
