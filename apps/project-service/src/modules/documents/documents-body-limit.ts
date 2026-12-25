import type { INestApplication } from '@nestjs/common';
import { json, type NextFunction, type Request, type Response } from 'express';

export const MAX_PAGE_CONTENT_LENGTH = 500_000;

/**
 * Pages save their whole content, which outgrows the 100 KB default. Only these
 * routes get the larger limit. Call before `app.init()`.
 */
export function useDocumentsBodyLimit(app: INestApplication, prefix = '') {
  const parse = json({ limit: '2mb' });
  // The wrapper's name matters: Nest skips its global JSON parser when it finds
  // a middleware called `jsonParser`, which would empty every other route's body.
  app.use(
    `${prefix}/documents`,
    function documentsBodyParser(req: Request, res: Response, next: NextFunction) {
      parse(req, res, next);
    },
  );
}
