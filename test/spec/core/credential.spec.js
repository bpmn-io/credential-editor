import { expect } from 'chai';

import {
  buildCredentialMetadata,
  buildCredentialValue,
  getSuggestedCredentialName,
  upsertInstance
} from 'src/core/credential';

const TEMPLATE = {
  id: 'io.example:conf:1',
  version: 3,
  properties: [
    { id: 'mode', type: 'Dropdown', binding: { name: 'mode' }, choices: [ { name: 'A', value: 'a' } ] },
    { id: 'key', binding: { name: 'key' }, condition: { property: 'mode', equals: 'a' } }
  ]
};


describe('core/credential', function() {

  describe('#buildCredentialValue', function() {

    it('should include visible fields only', function() {

      // when
      const visible = buildCredentialValue(TEMPLATE, { mode: 'a', key: 'k' });
      const hidden = buildCredentialValue(TEMPLATE, { mode: 'b', key: 'k' });

      // then
      expect(visible).to.eql({ mode: 'a', key: 'k' });
      expect(hidden).to.eql({ mode: 'b' });
    });


    it('should handle missing template', function() {
      expect(buildCredentialValue(null, {})).to.eql({});
    });

  });


  describe('#buildCredentialMetadata', function() {

    it('should stamp rendered template and version', function() {

      // when
      const metadata = buildCredentialMetadata({
        configurationTemplate: TEMPLATE,
        configurationTemplateVersion: 2,
        displayName: 'Prod'
      });

      // then
      expect(metadata).to.eql({
        kind: 'CREDENTIAL',
        displayName: 'Prod',
        configurationTemplate: 'io.example:conf:1',
        configurationTemplateVersion: 3
      });
    });


    it('should fall back to stored credential, then 1', function() {

      // given
      const instance = {
        name: 'a',
        metadata: { configurationTemplate: 'io.example:stored:1', configurationTemplateVersion: 5 }
      };

      // when
      const fromStored = buildCredentialMetadata({ configurationTemplate: null, instance, displayName: 'x' });
      const fromNothing = buildCredentialMetadata({ configurationTemplate: { id: 'a' }, displayName: 'x' });

      // then
      expect(fromStored.configurationTemplate).to.equal('io.example:stored:1');
      expect(fromStored.configurationTemplateVersion).to.equal(5);
      expect(fromNothing.configurationTemplateVersion).to.equal(1);
    });

  });


  describe('#getSuggestedCredentialName', function() {

    it('should use element name', function() {
      expect(getSuggestedCredentialName({ id: 'Task_1', businessObject: { name: ' Notify ' } })).to.equal('Notify');
    });


    it('should fall back to element id', function() {
      expect(getSuggestedCredentialName({ id: 'Task_1', businessObject: {} })).to.equal('Task_1');
    });


    it('should handle no element', function() {
      expect(getSuggestedCredentialName(undefined)).to.equal('');
    });

  });


  describe('#upsertInstance', function() {

    it('should add', function() {
      expect(upsertInstance([ { name: 'a' } ], { name: 'b' })).to.eql([ { name: 'a' }, { name: 'b' } ]);
    });


    it('should replace in place', function() {

      // when
      const instances = upsertInstance([ { name: 'a', v: 1 }, { name: 'b' } ], { name: 'a', v: 2 });

      // then
      expect(instances).to.eql([ { name: 'a', v: 2 }, { name: 'b' } ]);
    });

  });

});
