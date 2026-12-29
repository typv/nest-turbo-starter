'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';

export default function CostsHeader() {
   return (
      <div className="w-full flex items-center gap-2 border-b py-1.5 px-6 h-10">
         <SidebarTrigger />
         <h1 className="text-sm font-medium">Chi phí</h1>
      </div>
   );
}
