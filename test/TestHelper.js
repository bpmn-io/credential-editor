import Modeler from 'bpmn-js/lib/Modeler';

import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
  ZeebePropertiesProviderModule
} from 'bpmn-js-properties-panel';

import { CloudElementTemplatesPropertiesProviderModule } from 'bpmn-js-element-templates';

import ElementTemplateChooserModule from '@bpmn-io/element-template-chooser';
import ElementTemplatesIconsRenderer from '@bpmn-io/element-template-icon-renderer';

import ZeebeBehaviorsModule from 'camunda-bpmn-js-behaviors/lib/camunda-cloud';

import ModelerModdle from 'modeler-moddle/resources/modeler.json';
import ZeebeModdle from 'zeebe-bpmn-moddle/resources/zeebe.json';

import designSystemCss from '@camunda/design-system/styles.css';
import diagramJsCss from 'bpmn-js/dist/assets/diagram-js.css';
import bpmnJsCss from 'bpmn-js/dist/assets/bpmn-js.css';
import bpmnFontCss from 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import propertiesPanelCss from '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import elementTemplatesCss from 'bpmn-js-element-templates/dist/assets/element-templates.css';
import elementTemplateChooserCss from '@bpmn-io/element-template-chooser/dist/element-template-chooser.css';
import credentialEditorCss from '../assets/credential-editor.css';

import CredentialEditorModule from '../src/CredentialEditorModule';

import slackTemplates from './fixtures/slack-connection.json';
import showcaseTemplate from './fixtures/credential-showcase.json';

export const elementTemplates = [ ...slackTemplates, showcaseTemplate ];

export { default as processXml } from './fixtures/process.bpmn';

const insertedStyles = new Set();

/**
 * Insert a stylesheet once.
 *
 * @param {string} id
 * @param {string} css
 */
export function insertStyle(id, css) {
  if (insertedStyles.has(id)) {
    return;
  }

  insertedStyles.add(id);

  const style = document.createElement('style');

  style.setAttribute('data-style', id);
  style.textContent = css;

  document.head.appendChild(style);
}

/**
 * Insert the styles of every component under test.
 */
export function insertStyles() {
  insertStyle(
    'design-system',
    designSystemCss.replaceAll(
      'url("./files/',
      'url("/base/node_modules/@camunda/design-system/dist/files/'
    )
  );

  insertStyle('diagram-js', diagramJsCss);
  insertStyle('bpmn-js', bpmnJsCss);
  insertStyle('bpmn-font', bpmnFontCss);
  insertStyle('properties-panel', propertiesPanelCss);
  insertStyle('element-templates', elementTemplatesCss);
  insertStyle('element-template-chooser', elementTemplateChooserCss);
  insertStyle('credential-editor', credentialEditorCss);
}

/**
 * Create a modeler with element templates, properties panel and the credential editor.
 *
 * @param { {
 *   container: HTMLElement,
 *   propertiesContainer?: HTMLElement,
 *   host?: import('../src/host').CredentialHost,
 *   additionalModules?: Array<Object>
 * } } options
 *
 * @return {Modeler}
 */
export function createModeler(options) {
  const {
    container,
    propertiesContainer,
    host,
    additionalModules = []
  } = options;

  return new Modeler({
    container,
    additionalModules: [
      ZeebeBehaviorsModule,
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      ZeebePropertiesProviderModule,
      CloudElementTemplatesPropertiesProviderModule,
      ElementTemplateChooserModule,
      ElementTemplatesIconsRenderer,
      CredentialEditorModule,
      ...additionalModules
    ],
    moddleExtensions: {
      zeebe: ZeebeModdle,
      modeler: ModelerModdle
    },
    propertiesPanel: {
      parent: propertiesContainer
    },
    credentialEditor: {
      host
    },
    elementTemplates
  });
}

/**
 * Feed what a real host feeds into `configurationInstances`: the available
 * credentials, and what the user may do with them.
 *
 * @param {Modeler} modeler
 * @param {import('./InMemoryCredentialHost').default} host
 * @param { { create?: boolean, update?: boolean } } [permissions]
 */
export function connectHost(modeler, host, permissions = { create: true, update: true }) {
  const configurationInstances = modeler.get('configurationInstances');
  const eventBus = modeler.get('eventBus');

  const sync = () => {
    const instances = host.getInstances();

    configurationInstances.setState({
      selectableInstances: instances,
      referencedInstances: instances,
      available: true,
      loading: false,
      permissions
    });
  };

  sync();

  eventBus.on('credentialEditor.saved', sync);
}
