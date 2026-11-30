import { expect } from 'chai';

import {
  getCredentialIdError,
  getUniqueCredentialIdentity,
  toCredentialId,
  toRandomCredentialId
} from 'src/core/credential-id';


describe('core/credential-id', function() {

  describe('#toCredentialId', function() {

    it('should snake case display name', function() {

      // when
      const id = toCredentialId('My Slack — Production!');

      // then
      expect(id).to.equal('my_slack_production');
    });


    it('should prefix leading digit', function() {

      // when
      const id = toCredentialId('1st try');

      // then
      expect(id).to.equal('credential_1st_try');
    });


    it('should return empty if nothing to derive from', function() {

      // when
      const id = toCredentialId(' !!! ');

      // then
      expect(id).to.equal('');
    });

  });


  describe('#toRandomCredentialId', function() {

    it('should append suffix', function() {

      // when
      const id = toRandomCredentialId('Slack', 'a1b2c3');

      // then
      expect(id).to.equal('slack_a1b2c3');
    });


    it('should return empty if nothing to derive from', function() {

      // when
      const id = toRandomCredentialId('', 'a1b2c3');

      // then
      expect(id).to.equal('');
    });

  });


  describe('#getUniqueCredentialIdentity', function() {

    it('should keep free display name', function() {

      // when
      const identity = getUniqueCredentialIdentity('Slack', [], 'abc123');

      // then
      expect(identity).to.eql({
        displayName: 'Slack',
        credentialId: 'slack_abc123'
      });
    });


    it('should number taken display name', function() {

      // given
      const existing = [
        { name: 'a', metadata: { displayName: 'Slack' } },
        { name: 'b', metadata: { displayName: 'Slack 2' } }
      ];

      // when
      const identity = getUniqueCredentialIdentity(' Slack ', existing, 'abc123');

      // then
      expect(identity).to.eql({
        displayName: 'Slack 3',
        credentialId: 'slack_3_abc123'
      });
    });

  });


  describe('#getCredentialIdError', function() {

    it('should accept valid ID', function() {
      expect(getCredentialIdError('slack_abc123')).to.be.null;
    });


    [
      [ '', 'required' ],
      [ 'a'.repeat(257), 'at most 256' ],
      [ '1abc', 'must not start with a number' ],
      [ 'with-dash', 'only letters, numbers, and underscores' ],
      [ 'null', 'reserved' ]
    ].forEach(function([ id, message ]) {

      it(`should reject <${ id.slice(0, 12) }>`, function() {

        // when
        const error = getCredentialIdError(id);

        // then
        expect(error).to.include(message);
      });

    });

  });

});
