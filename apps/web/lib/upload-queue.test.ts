import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createUploadQueue, type UploadTask } from './upload-queue';

const file = (name: string) => ({ name }) as File;
const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('upload queue', () => {
   it('runs at most three uploads and keeps going after a failure', async () => {
      const pending = new Map<string, { resolve: () => void; reject: (error: Error) => void }>();
      let tasks: UploadTask[] = [];
      let uploaded = 0;
      const queue = createUploadQueue({
         upload: (item) =>
            new Promise<void>((resolve, reject) => pending.set(item.name, { resolve, reject })),
         onChange: (next) => (tasks = next),
         onUploaded: () => (uploaded += 1),
      });
      const statuses = () => tasks.map((task) => task.status);

      queue.add(['a', 'b', 'c', 'd'].map(file), null);
      assert.deepEqual(statuses(), ['uploading', 'uploading', 'uploading', 'waiting']);

      pending.get('a')!.reject(new Error('offline'));
      await tick();
      assert.deepEqual(statuses(), ['failed', 'uploading', 'uploading', 'uploading']);
      assert.equal(tasks[0].error, 'offline');

      for (const name of ['b', 'c', 'd']) pending.get(name)!.resolve();
      await tick();
      assert.equal(uploaded, 3);

      queue.retry(tasks[0].id);
      pending.get('a')!.resolve();
      await tick();
      assert.deepEqual(statuses(), ['done', 'done', 'done', 'done']);

      queue.clearFinished();
      assert.deepEqual(tasks, []);
   });
});
