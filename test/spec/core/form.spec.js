import { expect } from 'chai';

import {
  getFieldGroups,
  getFieldKey,
  getInitialFieldValues,
  getVisibleProperties,
  isConditionMet
} from 'src/core/form';


describe('core/form', function() {

  describe('#getFieldKey', function() {

    it('should prefer id', function() {
      expect(getFieldKey({ id: 'a', binding: { name: 'b' } })).to.equal('a');
    });


    it('should fall back to binding name', function() {
      expect(getFieldKey({ binding: { name: 'b' } })).to.equal('b');
    });

  });


  describe('#getInitialFieldValues', function() {

    it('should seed defaults', function() {

      // given
      const properties = [
        { id: 'text', value: 'hello' },
        { id: 'number', value: 5 },
        { id: 'empty' },
        { id: 'secret', secret: true },
        { id: 'required', type: 'Dropdown', choices: [ { name: 'A', value: 'a' } ] },
        { id: 'optional', type: 'Dropdown', optional: true, choices: [ { name: 'A', value: 'a' } ] }
      ];

      // when
      const values = getInitialFieldValues(properties);

      // then
      expect(values).to.eql({
        text: 'hello',
        number: '5',
        empty: '',
        secret: 'camunda.secrets.',
        required: 'a',
        optional: ''
      });
    });

  });


  describe('#getFieldGroups', function() {

    it('should group by declared group, rest last', function() {

      // given
      const properties = [
        { id: 'a', group: 'one' },
        { id: 'b' },
        { id: 'c', group: 'unknown' },
        { id: 'd', group: 'one' }
      ];

      const groups = [ { id: 'one', label: 'One' } ];

      // when
      const fieldGroups = getFieldGroups(properties, groups);

      // then
      expect(fieldGroups.map(({ id, label, properties }) => [ id, label, properties.map(p => p.id) ])).to.eql([
        [ 'one', 'One', [ 'a', 'd' ] ],
        [ 'default', 'Credential properties', [ 'b', 'c' ] ]
      ]);
    });

  });


  describe('#isConditionMet', function() {

    const values = { a: 'x', empty: '' };

    [
      [ undefined, true ],
      [ { property: 'a', equals: 'x' }, true ],
      [ { property: 'a', equals: 'y' }, false ],
      [ { property: 'missing', equals: '' }, true ],
      [ { property: 'a', oneOf: [ 'x', 'y' ] }, true ],
      [ { property: 'a', oneOf: [ 'y' ] }, false ],
      [ { property: 'empty', isEmpty: true }, true ],
      [ { property: 'missing', isEmpty: true }, true ],
      [ { property: 'a', isEmpty: true }, false ],
      [ { allMatch: [ { property: 'a', equals: 'x' }, { property: 'empty', isEmpty: true } ] }, true ],
      [ { allMatch: [ { property: 'a', equals: 'x' }, { property: 'a', equals: 'y' } ] }, false ]
    ].forEach(function([ condition, expected ]) {

      it(`should evaluate ${ JSON.stringify(condition) } to ${ expected }`, function() {
        expect(isConditionMet(condition, values)).to.equal(expected);
      });

    });

  });


  describe('#getVisibleProperties', function() {

    it('should drop properties with unmet condition', function() {

      // given
      const properties = [
        { id: 'a' },
        { id: 'b', condition: { property: 'a', equals: 'x' } }
      ];

      // then
      expect(getVisibleProperties(properties, { a: 'x' })).to.have.length(2);
      expect(getVisibleProperties(properties, { a: 'y' })).to.have.length(1);
    });

  });

});
