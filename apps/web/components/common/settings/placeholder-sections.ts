import type { MessageKey } from '@/i18n/types';

/** Config of settings sections whose backend contract is not enabled yet. */
export interface PlaceholderConfig {
   titleKey: MessageKey<'settings'>;
   descriptionKey?: MessageKey<'settings'>;
}

export const PLACEHOLDER_SECTIONS: Record<string, PlaceholderConfig> = {
   'slas': {
      titleKey: 'placeholderSlasTitle',
      descriptionKey: 'placeholderSlasDescription',
   },
   'project-updates': {
      titleKey: 'placeholderProjectUpdatesTitle',
      descriptionKey: 'placeholderProjectUpdatesDescription',
   },
   'documents': {
      titleKey: 'placeholderDocumentsTitle',
   },
   'customer-requests': {
      titleKey: 'placeholderCustomerRequestsTitle',
      descriptionKey: 'placeholderCustomerRequestsDescription',
   },
   'releases': {
      titleKey: 'placeholderReleasesTitle',
   },
   'pulse': {
      titleKey: 'placeholderPulseTitle',
      descriptionKey: 'placeholderPulseDescription',
   },
   'asks': {
      titleKey: 'placeholderAsksTitle',
      descriptionKey: 'placeholderAsksDescription',
   },
   'emojis': {
      titleKey: 'placeholderEmojisTitle',
   },
};
