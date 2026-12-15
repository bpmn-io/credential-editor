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


  describe('connection validation', function() {

    const FILLED = { username: 'jane', password: 'camunda.secrets.JANE' };

    // longer than the editor waits for input to settle
    const settled = () => new Promise(resolve => setTimeout(resolve, 1300));

    const statusLine = () => document.querySelector('.bio-credential-editor-validation');

    function renderValidatingEditor(props = {}) {
      const onValidate = sinon.stub().resolves({ status: 'ok', message: 'Connection works' });

      const result = renderEditor({
        secretReferences: [ 'camunda.secrets.JANE' ],
        onValidate,
        ...props
      });

      return { ...result, onValidate };
    }

    async function fill() {
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.JANE');
    }


    it('should show working connection once input settled', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // when
      await fill();

      // then
      expect(onValidate).not.to.have.been.called;

      expect(await screen.findByText('Connection works', {}, { timeout: 2000 })).to.exist;
      expect(statusLine().dataset.status).to.equal('ok');

      expect(onValidate).to.have.been.calledOnce;

      const result = onValidate.firstCall.args[0];

      expect(result.displayName).to.equal('Report upload');
      expect(result.name).to.match(/^report_upload_[a-z0-9]{6}$/);
      expect(result.values).to.eql(FILLED);
    });


    it('should show failure', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      onValidate.resolves({ status: 'failed', message: 'Authentication failed: invalid password' });

      // when
      await fill();

      // then
      expect(await screen.findByText('Authentication failed: invalid password', {}, { timeout: 2000 })).to.exist;
      expect(statusLine().dataset.status).to.equal('failed');
    });


    it('should not block saving on failure', async function() {

      // given
      const { onValidate, onSubmit } = renderValidatingEditor();

      onValidate.resolves({ status: 'failed', message: 'Connection refused' });

      await fill();

      await screen.findByText('Connection refused', {}, { timeout: 2000 });

      // when
      await user.click(submitButton());

      // then
      expect(onSubmit).to.have.been.calledOnce;
    });


    it('should fall back to default message', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      onValidate.resolves({ status: 'failed' });

      // when
      await fill();

      // then
      expect(await screen.findByText('The connection failed. Check the values you entered and try again.', {}, { timeout: 2000 })).to.exist;
    });


    it('should show nothing without verdict', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      onValidate.resolves(null);

      // when
      await fill();
      await settled();

      // then
      expect(onValidate).to.have.been.calledOnce;
      expect(statusLine().textContent).to.equal('');
    });


    it('should show nothing if validation fails', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      onValidate.rejects(new Error('network down'));

      // when
      await fill();
      await settled();

      // then
      expect(onValidate).to.have.been.calledOnce;
      expect(statusLine().textContent).to.equal('');
    });


    it('should wait for required fields', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // then
      expect(statusLine().dataset.status).to.equal('waiting');
      expect(statusLine().textContent).to.contain('Fill in all required fields');

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');

      // then
      expect(statusLine().dataset.status).to.equal('waiting');
      expect(onValidate).not.to.have.been.called;
    });


    it('should wait for existing secret', async function() {

      // given
      renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.NOPE');

      // then
      expect(statusLine().dataset.status).to.equal('waiting');
      expect(statusLine().textContent).to.contain('existing secret');
    });


    it('should not validate plain text secret', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'hunter2');
      await settled();

      // then
      expect(onValidate).not.to.have.been.called;

      expect(statusLine().dataset.status).to.equal('plainText');
      expect(statusLine().textContent).to.contain('plain text');
    });


    it('should ask for required fields before warning about plain text', async function() {

      // given
      renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Password/), 'hunter2');

      // then
      expect(statusLine().dataset.status).to.equal('waiting');
      expect(statusLine().textContent).to.contain('Fill in all required fields');

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');

      // then
      expect(statusLine().dataset.status).to.equal('plainText');
    });


    it('should validate once plain text secret got replaced', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'hunter2');

      // when
      await user.clear(screen.getByLabelText(/Password/));
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.JANE');

      // then
      expect(await screen.findByText('Connection works', {}, { timeout: 2000 })).to.exist;
      expect(onValidate).to.have.been.calledOnce;
    });


    it('should not validate secret reference without name', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.');
      await settled();

      // then
      expect(onValidate).not.to.have.been.called;
      expect(statusLine().dataset.status).to.equal('waiting');
    });


    it('should show checking until verdict arrived', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      let answer;

      onValidate.returns(new Promise(resolve => { answer = resolve; }));

      // when
      await fill();

      // then
      expect(statusLine().dataset.status).to.equal('checking');
      expect(statusLine().textContent).to.contain('Checking connection');

      // when
      await waitFor(() => expect(onValidate).to.have.been.calledOnce, { timeout: 2000 });

      // then
      expect(statusLine().dataset.status).to.equal('checking');

      // when
      answer({ status: 'ok', message: 'Connection works' });

      // then
      expect(await screen.findByText('Connection works')).to.exist;
      expect(statusLine().dataset.status).to.equal('ok');
    });


    it('should stop checking if no verdict', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      onValidate.resolves(null);

      // when
      await fill();
      await settled();

      // then
      expect(statusLine().dataset.status).not.to.exist;
      expect(statusLine().textContent).to.equal('');
    });


    it('should not validate incomplete input', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await settled();

      // then
      expect(onValidate).not.to.have.been.called;
    });


    it('should not validate reference to missing secret', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      // when
      await user.type(screen.getByLabelText(/Username/), 'jane');
      await user.type(screen.getByLabelText(/Password/), 'camunda.secrets.NOPE');
      await settled();

      // then
      expect(onValidate).not.to.have.been.called;
    });


    it('should not validate new credential before it changed', async function() {

      // given
      const { onValidate } = renderValidatingEditor({ initialValues: FILLED });

      // when
      await settled();

      // then
      expect(onValidate).not.to.have.been.called;
    });


    it('should validate stored credential right away', async function() {

      // when
      const { onValidate } = renderValidatingEditor({
        mode: 'edit',
        credentialName: 'existing_abc123',
        initialValues: FILLED
      });

      // then
      await waitFor(() => expect(onValidate).to.have.been.calledOnce, { timeout: 500 });

      expect(onValidate.firstCall.args[0].values).to.eql(FILLED);
      expect(await screen.findByText('Connection works')).to.exist;
    });


    it('should validate one draft at a time, ignoring outdated answers', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      let answerFirst;

      onValidate.onFirstCall().returns(new Promise(resolve => {
        answerFirst = resolve;
      }));

      onValidate.onSecondCall().resolves({ status: 'failed', message: 'Unknown user' });

      await fill();

      await waitFor(() => expect(onValidate).to.have.been.calledOnce, { timeout: 2000 });

      // when
      await user.type(screen.getByLabelText(/Username/), 'x');
      await settled();

      // then
      // the second draft waits for the first answer
      expect(onValidate).to.have.been.calledOnce;

      // when
      answerFirst({ status: 'ok', message: 'Connection works' });

      // then
      await waitFor(() => expect(onValidate).to.have.been.calledTwice);

      expect(onValidate.secondCall.args[0].values.username).to.equal('janex');
      expect(screen.queryByText('Connection works')).not.to.exist;

      expect(await screen.findByText('Unknown user')).to.exist;
    });


    it('should let a draft changed after settling wait for its own delay', async function() {

      // given
      const { onValidate } = renderValidatingEditor();

      let answerFirst;

      onValidate.onFirstCall().returns(new Promise(resolve => {
        answerFirst = resolve;
      }));

      await fill();

      await waitFor(() => expect(onValidate).to.have.been.calledOnce, { timeout: 2000 });

      // a second draft settles while the first is checked
      await user.type(screen.getByLabelText(/Username/), 'x');
      await settled();

      // when
      await user.type(screen.getByLabelText(/Username/), 'y');

      answerFirst({ status: 'ok', message: 'Connection works' });

      await new Promise(resolve => setTimeout(resolve, 300));

      // then
      expect(onValidate).to.have.been.calledOnce;

      await waitFor(() => expect(onValidate).to.have.been.calledTwice, { timeout: 2000 });

      expect(onValidate.secondCall.args[0].values.username).to.equal('janexy');
    });


    it('should hide verdict once input changed', async function() {

      // given
      renderValidatingEditor();

      await fill();

      await screen.findByText('Connection works', {}, { timeout: 2000 });

      // when
      await user.type(screen.getByLabelText(/Username/), 'x');

      // then
      expect(screen.queryByText('Connection works')).not.to.exist;
    });


    it('should not render status line without onValidate', async function() {

      // when
      renderEditor();

      await fill();

      // then
      expect(statusLine()).not.to.exist;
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
