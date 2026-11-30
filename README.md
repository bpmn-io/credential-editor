# @bpmn-io/credential-editor

[![CI](https://github.com/bpmn-io/credential-editor/actions/workflows/CI.yml/badge.svg)](https://github.com/bpmn-io/credential-editor/actions/workflows/CI.yml)

Create, edit and upgrade credentials for Camunda [configuration templates](https://github.com/bpmn-io/bpmn-js-element-templates) — the logic and the UI, shared between Camunda Modeler and Web Modeler.

The editor is driven by the `properties` of a configuration template. It renders groups, conditions, dropdowns, constraints and secret references, validates the input, and hands the result to your application. How credentials are stored, listed and authorized is up to you.

## Usage

Add the module next to [`bpmn-js-element-templates`](https://github.com/bpmn-io/bpmn-js-element-templates) and give it a [host](#host):

```javascript
import BpmnModeler from 'bpmn-js/lib/Modeler';

import { CloudElementTemplatesPropertiesProviderModule } from 'bpmn-js-element-templates';
import { CredentialEditorModule } from '@bpmn-io/credential-editor';

import '@camunda/design-system/styles.css';
import '@bpmn-io/credential-editor/assets/credential-editor.css';

const modeler = new BpmnModeler({
  additionalModules: [
    CloudElementTemplatesPropertiesProviderModule,
    CredentialEditorModule
  ],
  credentialEditor: {
    host
  }
});
```

The module reacts to the credential chooser of the properties panel:

| Chooser event | Editor |
| --- | --- |
| `configuration.create` | Create a credential, then select it |
| `configuration.edit` | Edit the selected credential |
| `configuration.upgrade` | Bring an outdated credential up to the rendered template |

Further events it fires:

| Event | Payload | When |
| --- | --- | --- |
| `configuration.created` | `{ element, property, instance }` | A credential was created; the chooser selects it |
| `credentialEditor.saved` | `{ mode, instance }` | A credential was created or updated |
| `credentialEditor.error` | `{ error }` | The editor could not open, or stored data could not be loaded |

The editor requires `react`, `react-dom` and [`@camunda/design-system`](https://github.com/camunda/design-system).

### Host

The host connects the editor to your backend. It has no knowledge of the editor, and the editor has none of your backend.

```javascript
const host = {

  // read the stored value of a credential, to edit it
  async getCredential(name) {
    return { value };
  },

  // persist a credential; reject with a user-facing `Error` to keep the editor open
  async createCredential({ name, value, metadata }) {},
  async updateCredential({ name, value, metadata }) {},

  // optional: existing `camunda.secrets.<name>` references, to suggest them and flag missing ones
  async getSecretReferences(properties) {
    return [ 'camunda.secrets.SLACK_TOKEN' ];
  }
};
```

See [`src/host.js`](./src/host.js) for the details. The host may also be supplied later through `modeler.get('credentialEditor').setHost(host)`.

What stays with your application:

* feeding the available credentials, their availability and the user's permissions into the `configurationInstances` service of `bpmn-js-element-templates`
* refreshing the instances referenced by the diagram on `credentialEditor.saved`

### Building blocks

The module is assembled from pieces that can be used on their own:

* `CredentialEditor`, the dialog as a React component
* the logic behind it, e.g. `toCredentialId`, `buildCredentialValue`, `buildCredentialMetadata`, `getFieldGroups`, `isConditionMet`

## Development

```sh
npm install

# lint, test and build
npm run all

# run the tests
npm test

# spin up a local Modeler with properties panel and element templates
npm start
```

`npm start` backs the editor with an in-memory host, [`test/InMemoryCredentialHost.js`](./test/InMemoryCredentialHost.js). There is no connection to Camunda. Select one of the tasks, open the _Connection_ group and create, edit or upgrade a credential. Tick _Fail next save_ to see a rejected write.

## License

MIT
