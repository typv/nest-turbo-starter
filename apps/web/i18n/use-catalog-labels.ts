import { useMemo } from 'react';
import { useTranslations } from 'use-intl';

interface CatalogEntry {
   id: string;
   name?: string;
}

/** Names of the fixed priority, health and role values, which the API only sends in English. */
export function useCatalogLabels() {
   const t = useTranslations('catalog');
   return useMemo(() => {
      const label =
         (group: 'priority' | 'health' | 'projectHealth' | 'projectHealthDescription' | 'role') =>
         ({ id, name }: CatalogEntry) => {
            const key = `${group}.${id}` as Parameters<typeof t.has>[0];
            return t.has(key) ? t(key as 'priority.urgent') : (name ?? id);
         };
      return {
         priorityLabel: label('priority'),
         healthLabel: label('health'),
         projectHealthLabel: label('projectHealth'),
         projectHealthDescription: label('projectHealthDescription'),
         roleLabel: (role: string) => label('role')({ id: role }),
      };
   }, [t]);
}
