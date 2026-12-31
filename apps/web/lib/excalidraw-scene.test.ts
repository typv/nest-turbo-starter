import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isTooLarge, MAX_SCENE_LENGTH, sceneFingerprint, toStoredScene } from './excalidraw-scene';

const element = (id: string, extra = {}) => ({ id, type: 'rectangle', version: 1, ...extra });

describe('a drawing to store', () => {
   it('leaves out erased elements and editor settings', () => {
      const appState = { viewBackgroundColor: '#fff', collaborators: new Map(), zoom: 2 };
      const { scene, hasImages } = toStoredScene(
         [element('a'), element('b', { isDeleted: true })],
         appState
      );
      assert.deepEqual(scene, {
         elements: [element('a')],
         appState: { viewBackgroundColor: '#fff' },
      });
      assert.equal(hasImages, false);
   });

   it('reports images it had to leave out, but not erased ones', () => {
      const image = { type: 'image' };
      const withImage = toStoredScene([element('a'), element('b', image)], {});
      assert.deepEqual(withImage, {
         scene: { elements: [element('a')], appState: {} },
         hasImages: true,
      });
      const erased = toStoredScene([element('b', { ...image, isDeleted: true })], {});
      assert.equal(erased.hasImages, false);
   });

   it('knows the size limit of the API', () => {
      const scene = (length: number) => ({ elements: ['x'.repeat(length)], appState: {} });
      assert.equal(isTooLarge(scene(10)), false);
      assert.equal(isTooLarge(scene(MAX_SCENE_LENGTH)), true);
   });
});

it('tells changed drawings from unchanged ones', () => {
   const of = (version: number, viewBackgroundColor = '#fff') =>
      sceneFingerprint({
         elements: [element('a', { version })],
         appState: { viewBackgroundColor },
      });
   assert.equal(of(1), of(1));
   assert.notEqual(of(1), of(2));
   assert.notEqual(of(1), of(1, '#000'));
});
