import { expect } from 'chai';

import sinon from 'sinon';

import { render, screen, waitFor } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import CredentialEditor from 'src/ui/CredentialEditor';

import { insertStyles } from '../../TestHelper';

import showcaseTemplate from '../../fixtures/credential-showcase.json';

const [ AWS, BASIC_AUTH ] = showcaseTemplate.configurationTemplates;


describe('<CredentialEditor>', function() {

  before(insertStyles);

  let user;

  beforeEach(function() {
    user = userEvent.setup();
  });


  function renderEditor(props = {}) {
    const onSubmit = sinon.stub().resolves();
    const onClose = sinon.spy();

    render(
      <CredentialEditor
        mode="create"
        configurationTemplate={ BASIC_AUTH }
        displayName="Report upload"
        onSubmit={ onSubmit }
        onClose={ onClose }
        { ...props }
      />
    );

    return { onSubmit, onClose };
  }

  const submitButton = (name = 'Create and select') => screen.getByRole('button', { name });


  describe('create', function() {

    it('should render title and template name', async function() {

      // when
      renderEditor();

      // then
      expect(await screen.findByRole('dialog', { name: 'Add credential' })).to.exist;
      expect(screen.getByText('Basic authentication')).to.exist;
    });


    it('should suggest name and show reference', async function() {

      // when
      renderEditor();

      // then
      expect(screen.getByLabelText('Credential name').value).to.equal('Report upload');
      expect(screen.getByText(/^=camunda\.vars\.env\.report_upload_[a-z0-9]{6}$/)).to.exist;
    });


    it('should number suggestion if name is taken', async function() {

      // when
      renderEditor({
        existingCredentials: [
          { name: 'a', metadata: { displayName: 'Report upload' } }
        ]
      });

      // then
      expect(screen.getByLabelText('Credential name').value).to.equal('Report upload 2');
    });


    it('should submit entered values', async function() {

      // given
      const { onSubmit } = renderEditor();

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.clear(screen.getByLabelText(/Password/));
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.JANE');

      // when
      await user.click(submitButton());

      // then
      expect(onSubmit).to.have.been.calledOnce;

      const result = onSubmit.firstCall.args[0];

      expect(result.displayName).to.equal('Report upload');
      expect(result.name).to.match(/^report_upload_[a-z0-9]{6}$/);
      expect(result.values).to.eql({ username: 'jane', password: 'camunda.secrets.JANE' });
    });


    it('should disable submit until required fields are filled', async function() {

      // given
      renderEditor();

      // then
      expect(submitButton().disabled).to.be.true;

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // then
      expect(submitButton().disabled).to.be.false;
    });


    it('should reject duplicate name', async function() {

      // given
      renderEditor({
        existingCredentials: [
          { name: 'a', metadata: { displayName: 'Taken' } }
        ]
      });

      // when
      await user.clear(screen.getByLabelText('Credential name'));
      await user.type(screen.getByLabelText('Credential name'), 'Taken');
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // then
      expect(screen.getByText(/already exists/)).to.exist;
      expect(submitButton().disabled).to.be.true;
    });


    it('should close on cancel', async function() {

      // given
      const { onClose } = renderEditor();

      // when
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      // then
      expect(onClose).to.have.been.calledOnce;
    });

  });


  describe('failure', function() {

    it('should show error and stay editable', async function() {

      // given
      const { onSubmit } = renderEditor();

      onSubmit.rejects(new Error('You are not allowed to do this.'));

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'x');

      // when
      await user.click(submitButton());

      // then
      expect(await screen.findByText('You are not allowed to do this.')).to.exist;

      await waitFor(() => expect(submitButton().disabled).to.be.false);
    });

  });


  describe('validation', function() {

    it('should show constraint error', async function() {

      // given
      renderEditor({
        configurationTemplate: AWS,
        initialValues: { authType: 'defaultCredentialsChain' }
      });

      // when
      await user.type(screen.getByLabelText(/Region/), 'nowhere');

      // then
      expect(screen.getByText('Region must look like eu-central-1.')).to.exist;
      expect(submitButton().disabled).to.be.true;

      // when
      await user.clear(screen.getByLabelText(/Region/));
      await user.type(screen.getByLabelText(/Region/), 'eu-central-1');

      // then
      expect(screen.queryByText(/must look like/)).not.to.exist;
      expect(submitButton().disabled).to.be.false;
    });


    it('should link description', async function() {

      // when
      renderEditor({
        configurationTemplate: AWS,
        initialValues: { region: 'eu-central-1' }
      });

      // then
      const link = screen.getByRole('link', { name: 'AWS documentation' });

      expect(link.getAttribute('href')).to.equal('https://docs.aws.amazon.com/general/latest/gr/rande.html');
    });

  });


  describe('conditions', function() {

    it('should show fields once condition is met', async function() {

      // when
      renderEditor({
        configurationTemplate: AWS,
        initialValues: { authType: 'defaultCredentialsChain' }
      });

      // then
      expect(screen.queryByLabelText(/Access key/)).not.to.exist;
    });


    it('should group fields', async function() {

      // when
      renderEditor({
        configurationTemplate: AWS,
        initialValues: { authType: 'credentials' }
      });

      // then
      expect(screen.getByRole('heading', { name: 'Authentication' })).to.exist;
      expect(screen.getByRole('heading', { name: 'Region' })).to.exist;
      expect(screen.getByLabelText(/Access key/)).to.exist;
    });

  });


  describe('secrets', function() {

    function renderSecretEditor(props = {}) {
      return renderEditor({
        initialValues: { username: 'jane', password: '' },
        secretReferences: [ 'camunda.secrets.JANE' ],
        ...props
      });
    }


    it('should warn about plain text', async function() {

      // given
      renderSecretEditor();

      // when
      await user.type(screen.getByLabelText(/Password/), 'hunter2');

      // then
      expect(screen.getByText(/Storing this as plaintext/)).to.exist;
      expect(submitButton().disabled).to.be.false;
    });


    it('should warn about incomplete reference', async function() {

      // given
      renderSecretEditor();

      // when
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.');

      // then
      expect(screen.getByText(/missing the secret name/)).to.exist;
    });


    it('should warn about missing secret once typing paused', async function() {

      // given
      renderSecretEditor();

      // when
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.NOPE');

      // then
      expect(await screen.findByText(/does not exist on the connected/)).to.exist;
    });


    it('should not warn about existing secret', async function() {

      // given
      renderSecretEditor();

      // when
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.JANE');

      // then
      await new Promise(resolve => setTimeout(resolve, 400));

      expect(screen.queryByText(/does not exist/)).not.to.exist;
      expect(screen.queryByText(/plaintext/)).not.to.exist;
    });


    it('should suggest existing secrets', async function() {

      // given
      renderSecretEditor();

      // when
      await user.click(screen.getByLabelText(/Password/));

      // then
      await user.click(await screen.findByRole('option', { name: 'camunda.secrets.JANE' }));

      expect(screen.getByLabelText(/Password/).value).to.equal('camunda.secrets.JANE');
    });

  });


  describe('edit', function() {

    it('should keep ID, and not suggest a new one', async function() {

      // given
      const { onSubmit } = renderEditor({
        mode: 'edit',
        displayName: 'Existing',
        credentialName: 'existing_abc123',
        existingCredentials: [
          { name: 'existing_abc123', metadata: { displayName: 'Existing' } }
        ],
        initialValues: { username: 'jane', password: 'camunda.secrets.JANE' }
      });

      // when
      await user.clear(screen.getByLabelText('Credential name'));
      await user.type(screen.getByLabelText('Credential name'), 'Renamed');
      await user.click(submitButton('Save'));

      // then
      expect(screen.getByRole('dialog', { name: 'Edit credential' })).to.exist;

      expect(onSubmit.firstCall.args[0]).to.eql({
        displayName: 'Renamed',
        name: 'existing_abc123',
        values: { username: 'jane', password: 'camunda.secrets.JANE' }
      });
    });


    it('should show loader, then loaded values', async function() {

      // given
      const props = {
        mode: 'edit',
        credentialName: 'existing_abc123',
        loading: true,
        onSubmit: sinon.stub().resolves(),
        onClose: sinon.spy(),
        configurationTemplate: BASIC_AUTH
      };

      const { rerender } = render(<CredentialEditor { ...props } />);

      expect(screen.getByRole('status', { name: 'Loading credential' })).to.exist;
      expect(screen.queryByLabelText(/Username/)).not.to.exist;

      // when
      rerender(
        <CredentialEditor
          { ...props }
          loading={ false }
          initialValues={ { username: 'jane', password: 'camunda.secrets.JANE' } } />
      );

      // then
      expect(screen.getByLabelText(/Username/).value).to.equal('jane');
    });


    it('should not overwrite input with late loaded values', async function() {

      // given
      const props = {
        mode: 'edit',
        credentialName: 'existing_abc123',
        onSubmit: sinon.stub().resolves(),
        onClose: sinon.spy(),
        configurationTemplate: BASIC_AUTH,
        initialValues: { username: '', password: '' }
      };

      const { rerender } = render(<CredentialEditor { ...props } />);

      await user.type(screen.getByLabelText(/Username/), 'typed');

      // when
      rerender(<CredentialEditor { ...props } initialValues={ { username: 'loaded', password: '' } } />);

      // then
      expect(screen.getByLabelText(/Username/).value).to.equal('typed');
    });

  });

});
