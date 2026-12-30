import { useTranslations } from 'use-intl';

/** Names from the API, translated; one that this version does not know is shown as it is. */
export function useToolNames() {
   const t = useTranslations('larkAgentConfig');
   const name = (group: 'tools' | 'areas' | 'fields', key: string) => {
      const path = `${group}.${key}` as Parameters<typeof t.has>[0];
      return t.has(path) ? t(path as Parameters<typeof t>[0]) : key;
   };
   return {
      tool: (key: string) => name('tools', key),
      area: (key: string) => name('areas', key),
      field: (key: string) => name('fields', key),
   };
}
