/** Mirrors project-service's ServerEventPayload. */
export interface ServerStatusPayload {
  projectName: string;
  monitorName: string;
  host: string;
  errorCode: string;
  startedAt: string;
  endedAt: string | null;
  timezone: string;
  mentions: { name: string; openId: string | null; telegramUsername: string | null }[];
  mentionAll: boolean;
  path: string;
}

/** What both bots say; `lines` are plain text, so callers that send markup must escape it. */
export interface ServerStatusText {
  icon: string;
  headline: string;
  monitorName: string;
  lines: string[];
}

export const CALL_FOR_HELP = 'Nhờ kiểm tra: ';
export const OPEN_UPTIME = 'Xem uptime';

const ERROR_TEXTS: Record<string, string> = {
  timeout: 'Không trả lời kịp',
  dns: 'Không tìm thấy tên miền',
  tls: 'Lỗi chứng chỉ',
  connection: 'Không kết nối được',
  blocked_address: 'Trỏ tới địa chỉ nội bộ',
};
const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

export function isServerEvent(eventType: string) {
  return eventType.startsWith('project.server_');
}

/** Null when the payload does not describe an outage. */
export function parseServerStatus(payloadJson: string): ServerStatusPayload | null {
  try {
    const payload = JSON.parse(payloadJson);
    return typeof payload?.monitorName === 'string' && Array.isArray(payload.mentions)
      ? payload
      : null;
  } catch {
    return null;
  }
}

export function serverStatusText(payload: ServerStatusPayload): ServerStatusText {
  const { monitorName, projectName, host, errorCode, startedAt, endedAt } = payload;
  const place = [`Dự án: ${projectName}`, `Địa chỉ: ${host}`];
  if (endedAt) {
    return {
      icon: '🟢',
      headline: 'Server đã sống lại',
      monitorName,
      lines: [...place, `Đã chết: ${outageText(startedAt, endedAt)}`],
    };
  }
  return {
    icon: '🔴',
    headline: 'Server chết',
    monitorName,
    lines: [
      ...place,
      `Lý do: ${errorText(errorCode)}`,
      `Lỗi từ: ${timeText(startedAt, payload.timezone)}`,
    ],
  };
}

function errorText(code: string) {
  const httpStatus = /^http_(\d{3})$/.exec(code)?.[1];
  return httpStatus
    ? `HTTP ${httpStatus}`
    : (ERROR_TEXTS[code] ?? ERROR_TEXTS.connection);
}

/** "14:05 30/12/2026" */
function timeText(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${value('hour')}:${value('minute')} ${value('day')}/${value('month')}/${value('year')}`;
}

/** Rounded like the outages on the uptime page. */
function outageText(startedAt: string, endedAt: string) {
  const minutes = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / MINUTE_MS);
  if (minutes < 1) return 'dưới 1 phút';
  if (minutes < HOUR_MINUTES) return `khoảng ${minutes} phút`;
  if (minutes < DAY_MINUTES) {
    return `khoảng ${Math.floor(minutes / HOUR_MINUTES)} giờ ${minutes % HOUR_MINUTES} phút`;
  }
  const hours = Math.floor((minutes % DAY_MINUTES) / HOUR_MINUTES);
  return `khoảng ${Math.floor(minutes / DAY_MINUTES)} ngày ${hours} giờ`;
}
