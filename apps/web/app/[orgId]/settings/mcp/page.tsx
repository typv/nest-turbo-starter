import McpGuide from '@/components/common/settings/mcp-guide';
import Header from '@/components/layout/headers/settings/header';
import MainLayout from '@/components/layout/main-layout';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'MCP setup guide' };

export default function Page() {
   return (
      <MainLayout header={<Header />} headersNumber={1}>
         <McpGuide />
      </MainLayout>
   );
}
