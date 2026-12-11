/**
 * A {@link import('../src/host').CredentialHost} that keeps credentials in
 * memory. Stands in for a real backend in tests and the playground.
 */
export default class InMemoryCredentialHost {

  /**
   * @param { {
   *   credentials?: Array<{ name: string, value: Object, metadata: Object }>,
   *   secretReferences?: string[]|null,
   *   delay?: number,
   *   validate?: (credential: import('../src/host').CredentialPayload) => import('../src/host').CredentialValidation|null
   * } } [options]
   *
   * With `validate`, the host validates credentials through it.
   */
  constructor(options = {}) {
    const {
      credentials = [],
      secretReferences = null,
      delay = 0,
      validate
    } = options;

    this.credentials = new Map(credentials.map(credential => [ credential.name, credential ]));
    this.secretReferences = secretReferences;
    this.delay = delay;

    /** an error to reject the next write with */
    this.failNextWrite = null;

    /** an error to reject every write with */
    this.failWrites = null;

    this.calls = [];

    if (validate) {
      this.validateCredential = async credential => {
        this.calls.push([ 'validateCredential', credential ]);

        await this._wait();

        return validate(credential);
      };
    }
  }

  getCredential = async name => {
    this.calls.push([ 'getCredential', name ]);

    await this._wait();

    const credential = this.credentials.get(name);

    if (!credential) {
      throw new Error(`credential <${ name }> not found`);
    }

    return { value: credential.value };
  };

  createCredential = async credential => {
    this.calls.push([ 'createCredential', credential ]);

    await this._write(credential);
  };

  updateCredential = async credential => {
    this.calls.push([ 'updateCredential', credential ]);

    await this._write(credential);
  };

  getSecretReferences = async () => {
    this.calls.push([ 'getSecretReferences' ]);

    await this._wait();

    return this.secretReferences;
  };

  /**
   * @return {Array<import('../src/host').ConfigurationInstance>}
   */
  getInstances() {
    return [ ...this.credentials.values() ].map(({ name, metadata }) => ({ name, metadata }));
  }

  async _write(credential) {
    await this._wait();

    if (this.failNextWrite) {
      const error = this.failNextWrite;

      this.failNextWrite = null;

      throw error;
    }

    if (this.failWrites) {
      throw this.failWrites;
    }

    this.credentials.set(credential.name, credential);
  }

  _wait() {
    return new Promise(resolve => setTimeout(resolve, this.delay));
  }
}
