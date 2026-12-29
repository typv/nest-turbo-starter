import TargetsHeader from '@/components/common/targets/targets-header';
import TargetsView from '@/components/common/targets/targets-view';
import MainLayout from '@/components/layout/main-layout';

export default function TargetsPage() {
   return (
      <MainLayout header={<TargetsHeader />} headersNumber={1}>
         <TargetsView />
      </MainLayout>
   );
}
