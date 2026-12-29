/**
 * Names an error for the log. The message is left out when there is a status or a code:
 * providers repeat the key or the request in it, and SDK errors carry the headers.
 */
export function errorSummary(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const { status, code } = error as { status?: unknown; code?: unknown };
  const details = [
    status !== undefined && `status ${status}`,
    code !== undefined && code !== null && `code ${code}`,
  ].filter(Boolean);
  return `${error.name}: ${details.join(', ') || error.message.slice(0, 120)}`;
}
