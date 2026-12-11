import { expect } from 'chai';

import { createRoot } from 'react-dom/client';

import {
  connectHost,
  controllerElement,
  createModeler,
  elementTemplates,
  insertStyle,
  insertStyles,
  processXml
} from '../TestHelper';

import InMemoryCredentialHost from '../InMemoryCredentialHost';

const singleStart = window.__env__ && window.__env__.SINGLE_START;

const SECRET_REFERENCES = [
  'camunda.secrets.AWS_KEY',
  'camunda.secrets.AWS_SECRET',
  'camunda.secrets.SLACK_TOKEN'
];

const SAMPLE_CREDENTIALS = [
  {
    name: 'slack_production',
    value: { slackOauthToken: 'camunda.secrets.SLACK_TOKEN' },
    metadata: {
      kind: 'CREDENTIAL',
      displayName: 'Slack production',
      configurationTemplate: 'io.camunda:slack-connection:1',
      configurationTemplateVersion: 2
    }
  },
  {
    name: 'aws_archive',
    value: {
      authentication: {
        type: 'credentials',
        accessKey: 'camunda.secrets.AWS_KEY',
        secretKey: 'camunda.secrets.AWS_SECRET'
      },
      region: 'eu-west-1'
    },
    metadata: {
      kind: 'CREDENTIAL',
      displayName: 'AWS archive (outdated, upgrade me)',
      configurationTemplate: 'io.bpmn.examples:aws-credentials:1',
      configurationTemplateVersion: 1
    }
  }
];

insertStyle('playground', `
  html, body { height: 100%; margin: 0; }

  .playground {
    display: grid;
    grid-template-columns: 1fr 400px;
    grid-template-rows: 1fr 220px;
    position: fixed;
    inset: 0;
    background: #fff;
  }

  .playground .canvas { grid-row: 1; grid-column: 1; }
  .playground .properties { grid-row: 1 / span 2; grid-column: 2; border-left: 1px solid #ccc; overflow: auto; }
  .playground .cluster {
    grid-row: 2; grid-column: 1; border-top: 1px solid #ccc; padding: 8px 12px;
    font: 12px/1.4 sans-serif; overflow: auto; background: #f7f7f8;
  }
  .playground .cluster h4 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; color: #666; }
  .playground .cluster pre { margin: 0 0 8px; white-space: pre-wrap; font-size: 11px; }
  .playground .cluster label { margin-right: 12px; }
`);

(singleStart === 'playground' ? it.only : it)('should boot playground', async function() {

  // given
  let validationFails = false;

  const host = new InMemoryCredentialHost({
    credentials: SAMPLE_CREDENTIALS,
    secretReferences: SECRET_REFERENCES,
    delay: 400,
    validate: () => validationFails
      ? { status: 'failed', message: 'The simulated cluster could not connect with this credential.' }
      : { status: 'ok', message: 'Connection works' }
  });

  const root = document.createElement('div');

  root.className = 'playground';

  root.innerHTML = `
    <div class="canvas"></div>
    <div class="properties"></div>
    <div class="controller"></div>
    <div class="cluster">
      <h4>Simulated cluster (in memory)</h4>
      <div>
        <label><input type="checkbox" data-option="fail"> Fail saves</label>
        <label><input type="checkbox" data-option="fail-validation"> Fail validation</label>
      </div>
      <pre data-output></pre>
    </div>
  `;

  document.body.appendChild(root);

  insertStyles();

  // when
  const modeler = createModeler({
    container: root.querySelector('.canvas'),
    propertiesContainer: root.querySelector('.properties')
  });

  await modeler.importXML(processXml);

  const refresh = connectHost(modeler, host);

  const output = root.querySelector('[data-output]');

  const renderCluster = () => {
    output.textContent = JSON.stringify([ ...host.credentials.values() ], null, 2);
  };

  renderCluster();

  const controllerRoot = createRoot(root.querySelector('.controller'));

  controllerRoot.render(controllerElement(modeler, {
    host,
    onSaved() {
      refresh();
      renderCluster();
    },
    onError(error) {
      console.error(error);
    }
  }));

  root.querySelector('[data-option="fail"]').addEventListener('change', event => {
    host.failWrites = event.target.checked ? new Error('The simulated cluster refused this credential.') : null;
  });

  root.querySelector('[data-option="fail-validation"]').addEventListener('change', event => {
    validationFails = event.target.checked;
  });

  // then
  expect(elementTemplates).to.have.length.above(0);
  expect(modeler.get('elementTemplates').getAll()).to.have.length(elementTemplates.length);

  if (!singleStart) {
    controllerRoot.unmount();
    modeler.destroy();
    root.remove();
  }
});
