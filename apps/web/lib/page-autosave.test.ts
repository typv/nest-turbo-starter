import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createPageAutosave, type SaveState } from './page-autosave';

function setup(save: (content: string, version: number) => Promise<{ contentVersion: number }>) {
   const states: SaveState[] = [];
   const autosave = createPageAutosave({
      content: 'start',
      version: 0,
      save,
      isConflict: (error) => error === 'conflict',
      onState: (state) => states.push(state),
   });
   return { autosave, states };
}

describe('page autosave', () => {
   it('does nothing when the content did not change', async () => {
      let calls = 0;
      const { autosave } = setup(async () => ({ contentVersion: ++calls }));
      await autosave.flush();
      assert.equal(calls, 0);
   });

   it('sends one request at a time and chains the returned version', async () => {
      const sent: [string, number][] = [];
      let release: () => void = () => {};
      const { autosave, states } = setup((content, version) => {
         sent.push([content, version]);
         return new Promise((resolve) => {
            release = () => resolve({ contentVersion: version + 1 });
         });
      });

      autosave.change('one');
      const first = autosave.flush();
      autosave.change('two');
      void autosave.flush();
      assert.deepEqual(sent, [['one', 0]]);

      release();
      await new Promise((resolve) => setImmediate(resolve));
      release();
      await first;

      assert.deepEqual(sent, [
         ['one', 0],
         ['two', 1],
      ]);
      assert.equal(states.at(-1), 'saved');
      assert.equal(autosave.hasUnsaved(), false);
   });

   it('stops saving after a conflict and keeps the typed text', async () => {
      let calls = 0;
      const { autosave, states } = setup(async () => {
         calls += 1;
         throw 'conflict';
      });

      autosave.change('mine');
      await autosave.flush();
      autosave.change('mine, more');
      await autosave.flush();

      assert.equal(calls, 1);
      assert.equal(states.at(-1), 'conflict');
      assert.equal(autosave.latestContent(), 'mine, more');
      assert.equal(autosave.hasUnsaved(), true);
   });

   it('can retry after an ordinary failure', async () => {
      let fail = true;
      const { autosave, states } = setup(async () => {
         if (fail) throw new Error('offline');
         return { contentVersion: 1 };
      });

      autosave.change('draft');
      await autosave.flush();
      assert.equal(states.at(-1), 'error');

      fail = false;
      await autosave.flush();
      assert.equal(states.at(-1), 'saved');
   });
});
