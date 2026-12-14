# AGENTS.md

**Read and apply our central [`BPMN_IO.instructions.md`](./.github/instructions/BPMN_IO.instructions.md) file before proceeding.** Treat its contents as if they were written directly in this file.

Instructions below extend those guidelines and take precedence if there is any conflict.

## Architecture

This library is the shared foundation for creating and editing credentials
(cluster variables bound to a configuration template) in Camunda Modeler and
Web Modeler. It holds the logic and the UI; it knows nothing about how a
credential is persisted.

* `src/core` — pure logic: credential IDs, secret references, template form
  schema, value and metadata mapping. No DOM, no React.
* `src/ui` — the editor dialog, built on `@camunda/design-system`.
* `src/orchestration.js` — what happens around the dialog, without React:
  resolve the template, load stored values and secrets, write through the host.
* `src/CredentialEditorController.js` — React component, rendered by the host
  application in its own tree (like `variable-outline`). Reacts to the
  `configuration.create`, `configuration.edit` and `configuration.upgrade`
  events of [`bpmn-js-element-templates`](https://github.com/bpmn-io/bpmn-js-element-templates),
  opens the editor, and fires `configuration.created` once saved. It is not a
  diagram-js module and must not own a React root.
* The host application supplies a `CredentialHost` (see `src/host.js`) that
  reads and writes credentials, and may validate the one being entered. There is no backend or connection logic in
  this repository, and there must not be.

Listing credentials, availability, permissions and connection state stay with
the host, which feeds them into the `configurationInstances` service.

## Playground

`npm start` opens a Modeler with properties panel and element templates, backed
by an in-memory host (`test/spec/Playground.spec.js`). Use it to validate editor changes.
