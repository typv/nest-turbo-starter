import assert from 'node:assert/strict';
import { it } from 'node:test';
import { svgSize } from './svg-size';

it('reads the size of a drawing from its view box', () => {
   assert.deepEqual(svgSize('<svg id="a" viewBox="0 0 370.2 105" width="100%"><g/></svg>'), {
      width: 371,
      height: 105,
   });
   assert.deepEqual(svgSize('<svg viewBox="-8,-8,20,10">'), { width: 20, height: 10 });
});

it('leaves the size open when there is no usable view box', () => {
   for (const svg of ['<svg width="10">', '<svg viewBox="0 0 0 5">', '<svg viewBox="a b c d">']) {
      assert.equal(svgSize(svg), undefined, svg);
   }
});
