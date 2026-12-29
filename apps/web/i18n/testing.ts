import { createTranslator } from 'use-intl';
import en from '../messages/en';
import type { Messages } from './types';

/** English translator for unit tests. */
export const englishTranslator = <Namespace extends keyof Messages>(namespace: Namespace) =>
   createTranslator<Messages, Namespace>({ locale: 'en', messages: en, namespace });
