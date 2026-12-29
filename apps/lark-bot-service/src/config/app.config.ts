import { registerAs } from '@nestjs/config';

export const getAppConfig = () => ({
  appName: process.env.LARK_BOT_SERVICE_APP_NAME || 'Lark Bot Service',
  appPort: Number(process.env.LARK_BOT_SERVICE_APP_PORT) || 3305,
  workerPollIntervalMs: Number(process.env.LARK_BOT_POLL_INTERVAL_MS) || 5000,
  /** Empty turns the AI agent off. */
  aiApiKey: process.env.AI_API_KEY || '',
  aiBaseUrl: process.env.AI_BASE_URL || 'https://api.deepseek.com',
  aiModel: process.env.AI_MODEL || 'deepseek-flash',
  aiDailyTurnLimit: Number(process.env.AI_DAILY_TURN_LIMIT) || 200,
  mcpServerUrl: process.env.MCP_SERVER_URL || 'http://mcp-server:3307/mcp',
});

export const appConfiguration = registerAs('app', getAppConfig);
