export type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

interface PageAutosaveOptions {
   content: string;
   version: number;
   save: (content: string, baseVersion: number) => Promise<{ contentVersion: number }>;
   isConflict: (error: unknown) => boolean;
   onState: (state: SaveState, error?: unknown) => void;
}

/**
 * Saves one page with a single request in flight. Each request carries the
 * version returned by the previous one, so a writer never conflicts with
 * itself. After a real conflict nothing else is sent.
 */
export function createPageAutosave(options: PageAutosaveOptions) {
   let saved = options.content;
   let latest = options.content;
   let version = options.version;
   let conflicted = false;
   let running: Promise<void> | null = null;

   const drain = async () => {
      while (latest !== saved) {
         const sending = latest;
         options.onState('saving');
         try {
            const result = await options.save(sending, version);
            saved = sending;
            version = result.contentVersion;
         } catch (error) {
            conflicted = options.isConflict(error);
            options.onState(conflicted ? 'conflict' : 'error', error);
            return;
         }
      }
      options.onState('saved');
   };

   return {
      change(content: string) {
         latest = content;
         if (!conflicted && !running && latest !== saved) options.onState('dirty');
      },
      flush(): Promise<void> {
         if (conflicted || (!running && latest === saved)) return Promise.resolve();
         running ??= drain().finally(() => {
            running = null;
         });
         return running;
      },
      hasUnsaved: () => latest !== saved,
      latestContent: () => latest,
   };
}
