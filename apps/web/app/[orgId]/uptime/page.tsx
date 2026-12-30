import { Suspense } from 'react';
import UptimeHeader from '@/components/common/uptime/uptime-header';
import UptimeView from '@/components/common/uptime/uptime-view';
import MainLayout from '@/components/layout/main-layout';

export default function UptimePage() {
   return (
      <MainLayout header={<UptimeHeader />} headersNumber={1}>
         <Suspense>
            <UptimeView />
         </Suspense>
      </MainLayout>
   );
}
