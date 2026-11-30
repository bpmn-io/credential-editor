import { expect } from 'chai';

import {
  getMissingSecretReference,
  getSecretReferences,
  isIncompleteSecretReference,
  isPlainTextSecretValue,
  isSecretField
} from 'src/core/secret-references';

const SECRET = { secret: true, type: 'String' };


describe('core/secret-references', function() {

  describe('#getSecretReferences', function() {

    it('should find all references', function() {

      // when
      const references = getSecretReferences('camunda.secrets.A and camunda.secrets.B-2');

      // then
      expect(references).to.eql([ 'camunda.secrets.A', 'camunda.secrets.B-2' ]);
    });


    it('should not match inside another token', function() {

      // then
      expect(getSecretReferences('foo.camunda.secrets.B')).to.eql([]);
      expect(getSecretReferences('camunda.secrets.camunda.secrets.B')).to.eql([ 'camunda.secrets.camunda' ]);
    });

  });


  describe('#isSecretField', function() {

    it('should be true for secret text', function() {
      expect(isSecretField(SECRET)).to.be.true;
    });


    it('should be false for secret dropdown', function() {
      expect(isSecretField({ ...SECRET, type: 'Dropdown' })).to.be.false;
    });


    it('should be false for non-secret', function() {
      expect(isSecretField({ type: 'String' })).to.be.false;
    });

  });


  describe('#isPlainTextSecretValue', function() {

    it('should flag plain text', function() {
      expect(isPlainTextSecretValue(SECRET, 'hunter2')).to.be.true;
    });


    it('should not flag reference, even if embedded', function() {
      expect(isPlainTextSecretValue(SECRET, 'camunda.secrets.A')).to.be.false;
      expect(isPlainTextSecretValue(SECRET, 'Bearer camunda.secrets.A')).to.be.false;
    });


    it('should not flag empty value or bare prefix', function() {
      expect(isPlainTextSecretValue(SECRET, '')).to.be.false;
      expect(isPlainTextSecretValue(SECRET, 'camunda.secrets.')).to.be.false;
    });

  });


  describe('#isIncompleteSecretReference', function() {

    it('should flag bare prefix', function() {
      expect(isIncompleteSecretReference(SECRET, 'camunda.secrets.')).to.be.true;
    });


    it('should not flag complete reference', function() {
      expect(isIncompleteSecretReference(SECRET, 'camunda.secrets.A')).to.be.false;
    });

  });


  describe('#getMissingSecretReference', function() {

    it('should return first missing', function() {

      // when
      const missing = getMissingSecretReference(
        'camunda.secrets.A camunda.secrets.B',
        [ 'camunda.secrets.A' ]
      );

      // then
      expect(missing).to.equal('camunda.secrets.B');
    });


    it('should return null if all exist', function() {
      expect(getMissingSecretReference('camunda.secrets.A', [ 'camunda.secrets.A' ])).to.be.null;
    });


    it('should return null if existence unknown', function() {
      expect(getMissingSecretReference('camunda.secrets.A', null)).to.be.null;
    });

  });

});
