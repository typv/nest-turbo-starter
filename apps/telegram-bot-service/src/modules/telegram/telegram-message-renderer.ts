/** Mirrors project-service's IntegrationEventPayload (snapshot sent over gRPC as JSON). */
export interface ActivityPayload {
  projectName: string;
  actorName: string;
  summary: string;
  issueIdentifier?: string;
  issueTitle?: string;
  path: string;
}

export const TELEGRAM_MAX_LENGTH = 4096;
const SAFE_LENGTH = 3800;
const MAX_LISTED_ISSUES = 10;

/** Escapes text for Telegram's HTML parse mode (also safe inside double-quoted attributes). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseActivityPayload(json: string): ActivityPayload | null {
  try {
    const value = JSON.parse(json) as Partial<ActivityPayload>;
    if (
      typeof value.projectName !== 'string' ||
      typeof value.actorName !== 'string' ||
      typeof value.summary !== 'string' ||
      typeof value.path !== 'string'
    ) {
      return null;
    }
    return value as ActivityPayload;
  } catch {
    return null;
  }
}

export function link(webBaseUrl: string, path: string, label: string) {
  const href = `${webBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

export function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function renderSingle(payload: ActivityPayload, webBaseUrl: string) {
  const lines = [
    `<b>${escapeHtml(truncate(payload.projectName, 200))}</b>`,
    `${escapeHtml(truncate(payload.actorName, 100))} ${escapeHtml(truncate(payload.summary, 2000))}`,
    payload.issueIdentifier
      ? link(
          webBaseUrl,
          payload.path,
          truncate(`${payload.issueIdentifier}: ${payload.issueTitle ?? ''}`.trim(), 300),
        )
      : link(webBaseUrl, payload.path, 'Open project'),
  ];
  return lines.join('\n');
}

/**
 * Telegram counts the limit after HTML parsing: tags, link targets and entity escapes
 * do not count, so `&amp;`-heavy text must not be measured raw.
 */
export function visibleLength(html: string): number {
  return html.replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|amp|quot|#\d+);/g, '_').length;
}

/** One summary for a bulk operation, grouped by change. */
function renderBulk(payloads: ActivityPayload[], webBaseUrl: string) {
  const [first] = payloads;
  const issueCount = new Set(payloads.map((p) => p.issueIdentifier ?? p.path)).size;
  const groups = new Map<string, ActivityPayload[]>();
  for (const payload of payloads) {
    groups.set(payload.summary, [...(groups.get(payload.summary) ?? []), payload]);
  }

  const lines = [
    `<b>${escapeHtml(truncate(first.projectName, 200))}</b>`,
    `${escapeHtml(truncate(first.actorName, 100))} updated ${issueCount} ${issueCount === 1 ? 'issue' : 'issues'}:`,
  ];
  for (const [summary, items] of groups) {
    const listed = items
      .slice(0, MAX_LISTED_ISSUES)
      .map((item) => link(webBaseUrl, item.path, item.issueIdentifier ?? 'item'));
    const more = items.length - listed.length;
    lines.push(
      `• ${escapeHtml(truncate(summary, 300))}: ${listed.join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
    );
  }

  // Keep under Telegram's limit by dropping whole lines (never cutting inside a tag).
  let text = lines.join('\n');
  while (visibleLength(text) > SAFE_LENGTH && lines.length > 3) {
    lines.splice(lines.length - 1, 1);
    text = `${lines.join('\n')}\n…`;
  }
  return text;
}

/** Renders one Telegram message for a claimed bundle; null when nothing is renderable. */
export function renderActivityMessage(
  payloads: ActivityPayload[],
  webBaseUrl: string,
): string | null {
  if (payloads.length === 0) return null;
  const text =
    payloads.length === 1
      ? renderSingle(payloads[0], webBaseUrl)
      : renderBulk(payloads, webBaseUrl);
  return visibleLength(text) <= TELEGRAM_MAX_LENGTH ? text : null;
}
