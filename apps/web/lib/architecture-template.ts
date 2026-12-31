import type { Translator } from '@/i18n/types';

/** A first version to fill in, in the language of the person who creates the page. */
export function architectureTemplate(t: Translator<'architecture'>): string {
   const row = (...cells: string[]) => `| ${cells.join(' | ')} |`;
   const label = (text: string) => `"${text}"`;

   const diagram = [
      'flowchart TB',
      `   user([${label(t('users'))}]) --> web[${label(t('web'))}]`,
      `   web --> api[${label(t('api'))}]`,
      `   subgraph server[${label(t('server'))}]`,
      `      api --> db[(${label(t('database'))})]`,
      '   end',
      `   git[${label(t('repository'))}] -->|${label(t('deploy'))}| server`,
   ].join('\n');

   return [
      `> ${t('noSecrets')}`,
      `## ${t('overview')}`,
      t('overviewHint'),
      `## ${t('deploymentDiagram')}`,
      `\`\`\`mermaid\n${diagram}\n\`\`\``,
      `## ${t('components')}`,
      [
         row(t('component'), t('runsOn'), t('owner')),
         row('---', '---', '---'),
         ...[t('web'), t('api'), t('database')].map((name) => row(name, '…', '…')),
      ].join('\n'),
      `## ${t('deployment')}`,
      `- ${t('deploymentStepOne')}\n- ${t('deploymentStepTwo')}`,
      `## ${t('recovery')}`,
      `- ${t('recoveryBackup')}\n- ${t('recoveryRestore')}`,
   ].join('\n\n');
}
