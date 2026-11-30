import { expect } from 'chai';

import {
  buildConfig,
  getFieldError,
  isFieldRequired,
  parseConfig,
  toFieldValues
} from 'src/core/config';


describe('core/config', function() {

  describe('#buildConfig', function() {

    it('should nest dotted binding names', function() {

      // given
      const fields = [
        { id: 'accessKey', binding: { name: 'authentication.accessKey' } },
        { id: 'region', binding: { name: 'region' } }
      ];

      // when
      const config = buildConfig(fields, { accessKey: 'A', region: 'eu-central-1' });

      // then
      expect(config).to.eql({
        authentication: { accessKey: 'A' },
        region: 'eu-central-1'
      });
    });


    it('should omit empty values', function() {

      // when
      const config = buildConfig([ { id: 'a', binding: { name: 'a' } } ], { a: '' });

      // then
      expect(config).to.eql({});
    });


    it('should convert types', function() {

      // given
      const fields = [
        { id: 'flag', type: 'Boolean', binding: { name: 'flag' } },
        { id: 'count', type: 'Number', binding: { name: 'count' } }
      ];

      // when
      const config = buildConfig(fields, { flag: 'true', count: '3' });

      // then
      expect(config).to.eql({ flag: true, count: 3 });
    });


    it('should not pollute prototype', function() {

      // when
      buildConfig([ { id: 'a', binding: { name: '__proto__.polluted' } } ], { a: 'x' });

      // then
      expect({}.polluted).not.to.exist;
    });

  });


  describe('#parseConfig', function() {

    it('should pass objects through', function() {
      expect(parseConfig({ a: 1 })).to.eql({ a: 1 });
    });


    it('should parse JSON', function() {
      expect(parseConfig('{"a":1}')).to.eql({ a: 1 });
    });


    it('should read garbage and nothing as empty', function() {
      expect(parseConfig('{nope')).to.eql({});
      expect(parseConfig(null)).to.eql({});
    });

  });


  describe('#toFieldValues', function() {

    it('should roundtrip with #buildConfig', function() {

      // given
      const properties = [
        { id: 'accessKey', binding: { name: 'authentication.accessKey' } },
        { id: 'region', binding: { name: 'region' } },
        { id: 'untouched', binding: { name: 'untouched' } }
      ];

      const values = { accessKey: 'A', region: 'eu-central-1' };

      // when
      const restored = toFieldValues(properties, buildConfig(properties, values));

      // then
      expect(restored).to.eql(values);
    });

  });


  describe('#isFieldRequired', function() {

    it('should require notEmpty fields', function() {
      expect(isFieldRequired({ constraints: { notEmpty: true } })).to.be.true;
      expect(isFieldRequired({})).to.be.false;
    });

  });


  describe('#getFieldError', function() {

    it('should require non-empty', function() {
      expect(getFieldError({ label: 'Key', constraints: { notEmpty: true } }, ' ')).to.equal('Key must not be empty.');
    });


    it('should enforce lengths', function() {
      expect(getFieldError({ label: 'Key', constraints: { maxLength: 2 } }, 'abc')).to.equal('Key cannot exceed 2 characters.');
      expect(getFieldError({ label: 'Key', constraints: { minLength: 2 } }, 'a')).to.equal('Key must be at least 2 characters.');
    });


    it('should enforce pattern', function() {

      // given
      const field = { label: 'Region', constraints: { pattern: { value: '^[a-z]+$', message: 'must be lowercase.' } } };

      // then
      expect(getFieldError(field, 'ABC')).to.equal('Region must be lowercase.');
      expect(getFieldError(field, 'abc')).to.be.null;
    });


    it('should accept valid and empty optional', function() {
      expect(getFieldError({ constraints: { pattern: '^a$' } }, 'a')).to.be.null;
      expect(getFieldError({}, '')).to.be.null;
    });

  });

});
