import { expect } from 'chai';

import sinon from 'sinon';

import Modeler from 'bpmn-js/lib/Modeler';

import { render, screen, waitFor, within } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import {
  connectHost,
  controllerElement,
  createModeler,
  insertStyles,
  processXml
} from '../TestHelper';

import InMemoryCredentialHost from '../InMemoryCredentialHost';

const BASIC_AUTH = {
  configurationTemplate: 'io.bpmn.examples:basic-auth:1',
  configurationTemplateVersion: 1
};

const AWS = {
  configurationTemplate: 'io.bpmn.examples:aws-credentials:1',
  configurationTemplateVersion: 2
};

const OUTDATED_AWS = {
  name: 'aws_archive',
  value: {
    authentication: { type: 'credentials', accessKey: 'camunda.secrets.AWS_KEY', secretKey: 'camunda.secrets.AWS_SECRET' },
    region: 'eu-west-1'
  },
  metadata: {
    kind: 'CREDENTIAL',
    displayName: 'AWS archive',
    configurationTemplate: 'io.bpmn.examples:aws-credentials:1',
    configurationTemplateVersion: 1
  }
};


describe('<CredentialEditorController>', function() {

  before(insertStyles);

  let modeler, host, user, container, propertiesContainer, view, onSaved, onError, refresh;

  beforeEach(function() {
    user = userEvent.setup();

    container = document.createElement('div');
    container.style.height = '400px';

    propertiesContainer = document.createElement('div');

    document.body.append(container, propertiesContainer);
  });

  afterEach(function() {
    view && view.unmount();

    modeler && modeler.destroy();

    container.remove();
    propertiesContainer.remove();
  });


  async function bootstrap(hostOptions = {}, permissions) {
    host = new InMemoryCredentialHost(hostOptions);

    modeler = createModeler({ container, propertiesContainer });

    await modeler.importXML(processXml);

    refresh = connectHost(modeler, host, permissions);

    onSaved = sinon.spy(refresh);
    onError = sinon.spy();

    view = render(controllerElement(modeler, { host, onSaved, onError }));

    return modeler;
  }

  const eventBus = () => modeler.get('eventBus');

  const listen = name => {
    const listener = sinon.spy();

    eventBus().on(name, listener);

    return listener;
  };

  const property = (templateId, id) => {
    const template = modeler.get('elementTemplates').getLatest(templateId)[ 0 ];

    return template.properties.find(property => property.id === id);
  };

  const dialog = name => screen.findByRole('dialog', { name });

  const select = id => {
    modeler.get('selection').select(modeler.get('elementRegistry').get(id));
  };


  describe('create', function() {

    let element;

    beforeEach(async function() {
      await bootstrap({ secretReferences: [ 'camunda.secrets.JANE' ] });

      element = modeler.get('elementRegistry').get('Task_Unbound');
    });


    it('should open, suggesting element name', async function() {

      // when
      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      // then
      await dialog('Add credential');

      expect(screen.getByLabelText('Credential name').value).to.equal('Upload report');
    });


    it('should create credential through host', async function() {

      // given
      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      await dialog('Add credential');

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.clear(screen.getByLabelText(/Password/));
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.JANE');
      await user.click(screen.getByRole('button', { name: 'Create and select' }));

      // then
      await waitFor(() => expect(screen.queryByRole('dialog')).not.to.exist);

      const [ credential ] = host.calls.find(([ method ]) => method === 'createCredential').slice(1);

      expect(credential.name).to.match(/^upload_report_[a-z0-9]{6}$/);

      expect(credential.value).to.eql({ username: 'jane', password: 'camunda.secrets.JANE' });

      expect(credential.metadata).to.eql({
        kind: 'CREDENTIAL',
        displayName: 'Upload report',
        configurationTemplate: 'io.bpmn.examples:basic-auth:1',
        configurationTemplateVersion: 1
      });
    });


    it('should report <configuration.created> and register instance', async function() {

      // given
      const created = listen('configuration.created');
      const saved = onSaved;

      const chooserProperty = property('io.bpmn.examples.CredentialShowcase.v1', 'basicAuth');

      eventBus().fire('configuration.create', { element, property: chooserProperty, ...BASIC_AUTH });

      await dialog('Add credential');

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // when
      await user.click(screen.getByRole('button', { name: 'Create and select' }));

      // then
      await waitFor(() => expect(created).to.have.been.calledOnce);

      const { instance } = created.firstCall.args[0];

      expect(created.firstCall.args[0].element).to.equal(element);
      expect(created.firstCall.args[0].property).to.equal(chooserProperty);

      expect(instance.metadata.displayName).to.equal('Upload report');

      expect(saved).to.have.been.calledOnce;

      expect(modeler.get('configurationInstances').getSelectableInstances().map(i => i.name))
        .to.include(instance.name);
    });


    it('should keep open and show error if host rejects', async function() {

      // given
      const created = listen('configuration.created');

      host.failNextWrite = new Error('Permission denied.');

      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      await dialog('Add credential');

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // when
      await user.click(screen.getByRole('button', { name: 'Create and select' }));

      // then
      expect(await screen.findByText('Permission denied.')).to.exist;

      expect(created).not.to.have.been.called;
      expect(screen.getByRole('dialog')).to.exist;
    });


    it('should close on cancel without writing', async function() {

      // given
      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      await dialog('Add credential');

      // when
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      // then
      await waitFor(() => expect(screen.queryByRole('dialog')).not.to.exist);

      expect(host.calls.filter(([ method ]) => method === 'createCredential')).to.be.empty;
    });


    it('should suggest existing secrets', async function() {

      // given
      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      await dialog('Add credential');

      // when
      await user.click(screen.getByLabelText(/Password/));

      // then
      expect(await screen.findByRole('option', { name: 'camunda.secrets.JANE' })).to.exist;
    });


    it('should close with diagram', async function() {

      // given
      eventBus().fire('configuration.create', { element, ...BASIC_AUTH });

      await dialog('Add credential');

      // when
      modeler.destroy();

      // then
      await waitFor(() => expect(screen.queryByRole('dialog')).not.to.exist);
    });

  });


  describe('edit and upgrade', function() {

    let element;

    beforeEach(async function() {
      await bootstrap({ credentials: [ OUTDATED_AWS ] });

      element = modeler.get('elementRegistry').get('Task_Outdated');
    });

    const instance = () => modeler.get('configurationInstances').getSelectableInstances()[ 0 ];


    it('should load stored values', async function() {

      // when
      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      // then
      await dialog('Edit credential');

      await waitFor(() => expect(screen.getByLabelText(/Region/).value).to.equal('eu-west-1'));

      expect(screen.getByLabelText('Credential name').value).to.equal('AWS archive');
      expect(screen.getByLabelText(/Access key/).value).to.equal('camunda.secrets.AWS_KEY');
    });


    it('should update credential, keeping ID', async function() {

      // given
      const saved = onSaved;
      const created = listen('configuration.created');

      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      await dialog('Edit credential');
      await waitFor(() => expect(screen.getByLabelText(/Region/).value).to.equal('eu-west-1'));

      // when
      await user.clear(screen.getByLabelText(/Region/));
      await user.type(screen.getByLabelText(/Region/), 'eu-central-1');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // then
      await waitFor(() => expect(saved).to.have.been.calledOnce);

      expect(created).not.to.have.been.called;

      const stored = host.credentials.get('aws_archive');

      expect(stored.value.region).to.equal('eu-central-1');
      expect(stored.value.authentication.accessKey).to.equal('camunda.secrets.AWS_KEY');
    });


    it('should stamp current template version on upgrade', async function() {

      // given
      eventBus().fire('configuration.upgrade', { element, instance: instance(), ...AWS });

      await dialog('Upgrade credential');
      await waitFor(() => expect(screen.getByLabelText(/Region/).value).to.equal('eu-west-1'));

      // when
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // then
      await waitFor(() => expect(screen.queryByRole('dialog')).not.to.exist);

      expect(host.credentials.get('aws_archive').metadata.configurationTemplateVersion).to.equal(2);
    });


    it('should not open if stored value cannot be read', async function() {

      // given
      const error = onError;

      host.credentials.clear();

      // when
      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      // then
      await waitFor(() => expect(error).to.have.been.calledOnce);

      await waitFor(() => expect(screen.queryByRole('dialog')).not.to.exist);
    });

  });


  describe('connection validation', function() {

    let element;

    const instance = () => modeler.get('configurationInstances').getSelectableInstances()[ 0 ];

    it('should validate through host', async function() {

      // given
      await bootstrap({
        credentials: [ OUTDATED_AWS ],
        validate: () => ({ status: 'failed', message: 'The access key was rejected.' })
      });

      element = modeler.get('elementRegistry').get('Task_Outdated');

      // when
      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      // then
      expect(await screen.findByText('The access key was rejected.')).to.exist;

      const [ , credential ] = host.calls.find(([ name ]) => name === 'validateCredential');

      expect(credential).to.eql({
        name: 'aws_archive',
        value: OUTDATED_AWS.value,
        metadata: { ...OUTDATED_AWS.metadata, configurationTemplateVersion: 2 }
      });
    });


    it('should drop verdict of replaced host', async function() {

      // given
      await bootstrap({
        credentials: [ OUTDATED_AWS ],
        delay: 300,
        validate: () => ({ status: 'ok', message: 'Checked by the first host' })
      });

      element = modeler.get('elementRegistry').get('Task_Outdated');

      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      await waitFor(() => expect(host.calls.some(([ name ]) => name === 'validateCredential')).to.be.true);

      const otherHost = new InMemoryCredentialHost({
        credentials: [ OUTDATED_AWS ],
        validate: () => ({ status: 'ok', message: 'Checked by the second host' })
      });

      // when
      view.rerender(controllerElement(modeler, { host: otherHost, onSaved, onError }));

      await new Promise(resolve => setTimeout(resolve, 600));

      // then
      expect(screen.queryByText('Checked by the first host')).not.to.exist;
    });


    it('should not validate without host support', async function() {

      // given
      await bootstrap({ credentials: [ OUTDATED_AWS ] });

      element = modeler.get('elementRegistry').get('Task_Outdated');

      // when
      eventBus().fire('configuration.edit', { element, instance: instance(), ...AWS });

      await dialog('Edit credential');
      await waitFor(() => expect(screen.getByLabelText(/Region/).value).to.equal('eu-west-1'));

      // then
      expect(document.querySelector('.bio-credential-editor-validation')).not.to.exist;
    });

  });


  describe('without configuration template', function() {

    beforeEach(async function() {
      await bootstrap({ credentials: [ OUTDATED_AWS ] });
    });


    it('should not open', async function() {

      // given
      const element = modeler.get('elementRegistry').get('Task_Outdated');
      const instance = modeler.get('configurationInstances').getSelectableInstances()[ 0 ];

      // when
      eventBus().fire('configuration.edit', {
        element,
        instance,
        configurationTemplate: 'unknown.template',
        configurationTemplateVersion: 1
      });

      // then
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(screen.queryByRole('dialog')).not.to.exist;
    });

  });


  describe('without host', function() {

    it('should report error', async function() {

      // given
      await bootstrap();

      view.rerender(controllerElement(modeler, { host: null, onSaved, onError }));

      const error = onError;

      // when
      eventBus().fire('configuration.create', {
        element: modeler.get('elementRegistry').get('Task_Unbound'),
        ...BASIC_AUTH
      });

      // then
      await waitFor(() => expect(error).to.have.been.calledOnce);

      expect(screen.queryByRole('dialog')).not.to.exist;
    });


    it('should use host supplied later', async function() {

      // given
      await bootstrap();

      const laterHost = new InMemoryCredentialHost();

      view.rerender(controllerElement(modeler, { host: laterHost, onSaved, onError }));

      eventBus().fire('configuration.create', {
        element: modeler.get('elementRegistry').get('Task_Unbound'),
        ...BASIC_AUTH
      });

      await dialog('Add credential');

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // when
      await user.click(screen.getByRole('button', { name: 'Create and select' }));

      // then
      await waitFor(() => expect(onSaved).to.have.been.calledOnce);

      expect(laterHost.credentials.size).to.equal(1);
      expect(host.calls.filter(([ method ]) => method === 'createCredential')).to.be.empty;
    });

  });


  describe('without element templates', function() {

    it('should render nothing', async function() {

      // given
      const plainModeler = new Modeler({ container });

      // when
      view = render(controllerElement(plainModeler, { host: new InMemoryCredentialHost(), onSaved: sinon.spy(), onError: sinon.spy() }));

      plainModeler.get('eventBus').fire('configuration.create', BASIC_AUTH);

      // then
      expect(screen.queryByRole('dialog')).not.to.exist;

      // cleanup
      view.unmount();
      plainModeler.destroy();
    });

  });


  describe('onOpenChange', function() {

    let onOpenChange;

    beforeEach(async function() {
      await bootstrap();

      onOpenChange = sinon.spy();

      view.rerender(controllerElement(modeler, { host, onSaved, onError, onOpenChange }));
    });

    const open = () => eventBus().fire('configuration.create', {
      element: modeler.get('elementRegistry').get('Task_Unbound'),
      ...BASIC_AUTH
    });


    it('should not report before the editor opens', function() {

      // then
      expect(onOpenChange).not.to.have.been.called;
    });


    it('should report opening once', async function() {

      // when
      open();

      await dialog('Add credential');

      // then
      expect(onOpenChange).to.have.been.calledOnceWithExactly(true);
    });


    it('should report closing', async function() {

      // given
      open();

      await dialog('Add credential');

      // when
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      // then
      await waitFor(() => expect(onOpenChange).to.have.been.calledTwice);

      expect(onOpenChange.secondCall).to.have.been.calledWithExactly(false);
    });


    it('should report closing on unmount', async function() {

      // given
      open();

      await dialog('Add credential');

      // when
      view.unmount();

      // then
      expect(onOpenChange.lastCall).to.have.been.calledWithExactly(false);
    });

  });


  describe('unmount', function() {

    it('should stop listening', async function() {

      // given
      await bootstrap();

      view.unmount();

      // when
      eventBus().fire('configuration.create', {
        element: modeler.get('elementRegistry').get('Task_Unbound'),
        ...BASIC_AUTH
      });

      // then
      expect(screen.queryByRole('dialog')).not.to.exist;
    });


    it('should close editor', async function() {

      // given
      await bootstrap();

      eventBus().fire('configuration.create', {
        element: modeler.get('elementRegistry').get('Task_Unbound'),
        ...BASIC_AUTH
      });

      await dialog('Add credential');

      // when
      view.unmount();

      // then
      expect(screen.queryByRole('dialog')).not.to.exist;
    });

  });


  describe('chooser integration', function() {

    it('should create and select credential', async function() {

      // given
      await bootstrap();

      select('Task_Unbound');

      const panel = within(propertiesContainer);

      await user.click(await panel.findByText('Connection'));

      // when
      await user.click(await panel.findByText('Choose AWS credentials'));
      await user.click(await panel.findByRole('option', { name: /Create/ }));

      await dialog('Add credential');

      await user.clear(screen.getByLabelText('Credential name'));
      await user.type(screen.getByLabelText('Credential name'), 'AWS production');
      await user.type(screen.getByLabelText(/Access key/), 'AWS_KEY');
      await user.type(screen.getByLabelText(/Secret key/), 'AWS_SECRET');
      await user.type(screen.getByLabelText(/Region/), 'eu-central-1');

      await user.click(screen.getByRole('button', { name: 'Create and select' }));

      // then
      expect(await panel.findByText('AWS production')).to.exist;

      const input = modeler.get('elementRegistry').get('Task_Unbound')
        .businessObject.extensionElements.get('values')[ 0 ].get('inputParameters')[ 0 ];

      expect(input.target).to.equal('awsConfiguration');
      expect(input.source).to.match(/^=camunda\.vars\.env\.aws_production_[a-z0-9]{6}$/);
    });


    it('should offer upgrade of outdated credential', async function() {

      // given
      await bootstrap({ credentials: [ OUTDATED_AWS ] });

      select('Task_Outdated');

      const panel = within(propertiesContainer);

      await user.click(await panel.findByText('Connection'));

      // when
      await user.click(await panel.findByRole('button', { name: 'More actions' }));
      await user.click(await panel.findByRole('menuitem', { name: 'Upgrade' }));

      // then
      expect(await dialog('Upgrade credential')).to.exist;
    });

  });

});
