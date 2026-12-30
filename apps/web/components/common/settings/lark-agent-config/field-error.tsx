export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
   return (
      <p id={id} role="alert" className="text-xs text-destructive mt-1">
         {children}
      </p>
   );
}
