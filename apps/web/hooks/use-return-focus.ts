import { useState } from 'react';

/** The focused control; for a menu item, which goes away, the button of its menu. */
function focusedControl(): HTMLElement | null {
   const active = document.activeElement;
   if (!(active instanceof HTMLElement)) return null;
   const triggerId = active.closest('[role="menu"]')?.getAttribute('aria-labelledby');
   return triggerId ? document.getElementById(triggerId) : active;
}

/**
 * `onCloseAutoFocus` for a dialog that is mounted to open it. Without a
 * `DialogTrigger`, Radix leaves the page with nothing focused after closing.
 */
export function useReturnFocus() {
   const [opener] = useState(focusedControl);
   return (event: Event) => {
      event.preventDefault();
      opener?.focus();
   };
}
