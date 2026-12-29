import { Suspense } from 'react';
import CostsHeader from '@/components/common/costs/costs-header';
import CostsView from '@/components/common/costs/costs-view';
import MainLayout from '@/components/layout/main-layout';

export default function CostsPage() {
   return (
      <MainLayout header={<CostsHeader />} headersNumber={1}>
         <Suspense>
            <CostsView />
         </Suspense>
      </MainLayout>
   );
}
