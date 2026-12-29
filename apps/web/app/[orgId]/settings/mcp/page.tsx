import McpGuide from '@/components/common/settings/mcp-guide';
import Header from '@/components/layout/headers/settings/header';
import MainLayout from '@/components/layout/main-layout';
import type { Metadata } from 'next';
import { getTranslator } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslator('settings');
   return { title: t('mcpSetupGuide') };
}

export default function Page() {
   return (
      <MainLayout header={<Header />} headersNumber={1}>
         <McpGuide />
      </MainLayout>
   );
}
