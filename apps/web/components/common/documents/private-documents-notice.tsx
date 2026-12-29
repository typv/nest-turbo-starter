import { Lock } from 'lucide-react';

/** Shown to workspace members who are not part of the project. */
export function PrivateDocumentsNotice() {
   return (
      <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
         <Lock className="size-8 text-muted-foreground" aria-hidden />
         <p className="text-sm font-medium">These documents are private to the project</p>
         <p className="max-w-sm text-sm text-muted-foreground">
            Only the project lead, project members and workspace admins can open them.
         </p>
      </div>
   );
}
