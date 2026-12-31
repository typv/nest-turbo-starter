import RecurringTasksHeader from '@/components/common/recurring-tasks/recurring-tasks-header';
import RecurringTasksView from '@/components/common/recurring-tasks/recurring-tasks-view';
import MainLayout from '@/components/layout/main-layout';

export default function RecurringTasksPage() {
   return (
      <MainLayout header={<RecurringTasksHeader />} headersNumber={1}>
         <RecurringTasksView />
      </MainLayout>
   );
}
