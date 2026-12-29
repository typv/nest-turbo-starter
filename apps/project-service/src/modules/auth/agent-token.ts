import { JwtService } from '@nestjs/jwt';
import { createHmac } from 'node:crypto';

/** Starts like an API key, so mcp-server forwards it to this service unchanged. */
export const AGENT_TOKEN_PREFIX = 'circle_agent_';
const EXPIRES_IN_SECONDS = 5 * 60;

export interface AgentTokenClaims {
  memberId: string;
  /** The only workspace the token can reach, whatever else the member can access. */
  workspaceId: string;
}

const jwt = new JwtService({});

/** Its own key: without the prefix, the token must not pass as a session in any service. */
function signingKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return createHmac('sha256', secret).update('circle-agent-token').digest();
}

export function signAgentToken({ memberId, workspaceId }: AgentTokenClaims): string {
  const token = jwt.sign(
    { sub: memberId, workspaceId },
    { secret: signingKey(), algorithm: 'HS256', expiresIn: EXPIRES_IN_SECONDS },
  );
  return `${AGENT_TOKEN_PREFIX}${token}`;
}

/** Returns undefined for a token that is expired, altered or signed with another key. */
export function verifyAgentToken(token: string): AgentTokenClaims | undefined {
  try {
    const payload = jwt.verify<{ sub?: string; workspaceId?: string }>(
      token.slice(AGENT_TOKEN_PREFIX.length),
      { secret: signingKey(), algorithms: ['HS256'] },
    );
    return payload.sub && payload.workspaceId
      ? { memberId: payload.sub, workspaceId: payload.workspaceId }
      : undefined;
  } catch {
    return undefined;
  }
}
