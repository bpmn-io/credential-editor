# @bpmn-io/credential-editor

[![CI](https://github.com/bpmn-io/credential-editor/actions/workflows/CI.yml/badge.svg)](https://github.com/bpmn-io/credential-editor/actions/workflows/CI.yml)

Create, edit and upgrade credentials for Camunda [configuration templates](https://github.com/bpmn-io/bpmn-js-element-templates) — the logic and the UI, shared between Camunda Modeler and Web Modeler.

The editor is driven by the `properties` of a configuration template. It renders groups, conditions, dropdowns, constraints and secret references, validates the input, and hands the result to your application. How credentials are stored, listed and authorized is up to you.

## Usage

Render the controller once, in your React tree. Give it the `injector` of the [bpmn-js](https://github.com/bpmn-io/bpmn-js) modeler, which must use the credential chooser of [`bpmn-js-element-templates`](https://github.com/bpmn-io/bpmn-js-element-templates), and a [host](#host):

```javascript
import { TooltipProvider } from '@camunda/design-system';
import { CredentialEditorController } from '@bpmn-io/credential-editor';

import '@camunda/design-system/styles.css';
import '@bpmn-io/credential-editor/assets/credential-editor.css';

function Editor({ modeler, host }) {
  return (
    <TooltipProvider>
      <CredentialEditorController
        injector={ modeler.get('injector') }
        host={ host }
        onSaved={ ({ mode, instance }) => refreshInstances() }
        onError={ error => console.error(error) } />
    </TooltipProvider>
  );
}
```

The controller renders nothing until the chooser of the properties panel asks for it:

| Chooser event | Editor |
| --- | --- |
| `configuration.create` | Create a credential, then select it |
| `configuration.edit` | Edit the selected credential |
| `configuration.upgrade` | Bring an outdated credential up to the rendered template |

It reports back with `configuration.created` on the event bus, which makes the chooser select the new credential.

| Prop | Description |
| --- | --- |
| `injector` | Injector of the bpmn-js modeler. Switching it re-subscribes. |
| `host` | The [host](#host). May be `null` or change at any time; the editor does not open without one. |
| `onSaved` | Called with `{ mode, instance }` after a credential was created or updated |
| `onError` | Called with an `Error` if the editor could not open or stored data could not be loaded |
| `onOpenChange` | Called with `true` when the editor opens and `false` once it closed, e.g. to tie keyboard handling to it |

The editor requires `react` and [`@camunda/design-system`](https://github.com/camunda/design-system). Render a `TooltipProvider` of the design system once, as it recommends.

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
  },

  // optional: check whether the credential being entered works; `null` shows nothing
  async validateCredential({ name, value, metadata }) {
    return { status: 'failed', message: 'Invalid token' };
  }
};
```

With `validateCredential`, the editor checks the input once it is complete and has not changed for a second, and shows the verdict in a notice under the title. Until then it shows that it is waiting for required input, or checking. It does not check while a secret field holds plain text, and recommends referencing a secret instead. It never blocks saving.

See [`src/host.js`](./src/host.js) for the details. What stays with your application:

* feeding the available credentials, their availability and the user's permissions into the `configurationInstances` service of `bpmn-js-element-templates`
* refreshing the instances referenced by the diagram in `onSaved`

### Building blocks

The controller is assembled from pieces that can be used on their own:

* `CredentialEditor`, the dialog as a controlled React component
* the orchestration behind the controller, e.g. `resolveConfigurationTemplate`, `loadCredentialValues`, `writeCredential`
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

`npm start` backs the editor with an in-memory host, [`test/InMemoryCredentialHost.js`](./test/InMemoryCredentialHost.js). There is no connection to Camunda. Select one of the tasks, open the _Connection_ group and create, edit or upgrade a credential. Tick _Fail saves_ to see a rejected write.

## License

MIT
