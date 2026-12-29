import { EntityManager } from '@mikro-orm/core';
import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ApiKey, Member } from '../../../data-access';
import { hashApiKey, readApiKey } from '../../api-keys/api-key-token';
import { isAgentRoute, limitRequestToWorkspace } from '../agent-access';
import { AGENT_TOKEN_PREFIX, verifyAgentToken } from '../agent-token';
import { AuthenticatedMember } from '../strategies/jwt.strategy';

const LAST_USED_PRECISION_MS = 60_000;

/** Accepts a personal API key or an agent token as the bearer; anything else is a JWT. */
@Injectable()
export class ApiKeyOrJwtAuthGuard extends JwtAuthGuard {
  constructor(
    reflector: Reflector,
    private readonly em: EntityManager,
  ) {
    super(reflector);
  }

  override canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return super.canActivate(context);
    const request = context.switchToHttp().getRequest();
    const key = readApiKey(request.headers.authorization);
    if (!key) return super.canActivate(context);
    const user = key.startsWith(AGENT_TOKEN_PREFIX)
      ? this.authenticateAgent(key, request.method, request.path)
      : this.authenticate(key);
    return user.then((member) => {
      request.user = member;
      return true;
    });
  }

  private async authenticateAgent(
    token: string,
    method: string,
    path: string,
  ): Promise<AuthenticatedMember> {
    const claims = verifyAgentToken(token);
    const member = claims && (await this.em.findOne(Member, { id: claims.memberId }));
    if (!member) throw new UnauthorizedException('Invalid or expired agent token');
    if (!isAgentRoute(method, path)) {
      throw new ForbiddenException('The agent cannot use this part of Circle');
    }
    limitRequestToWorkspace(claims.workspaceId);
    return { id: member.id, email: member.email, name: member.name, role: member.role };
  }

  private async authenticate(
    key: string,
  ): Promise<AuthenticatedMember & { apiKeyId: string }> {
    const apiKey = await this.em.findOne(ApiKey, { keyHash: hashApiKey(key) });
    const member = apiKey && (await this.em.findOne(Member, { id: apiKey.memberId }));
    if (!member) throw new UnauthorizedException('Invalid or revoked API key');

    const now = new Date();
    if (now.getTime() - (apiKey.lastUsedAt?.getTime() ?? 0) > LAST_USED_PRECISION_MS) {
      await this.em.nativeUpdate(ApiKey, { id: apiKey.id }, { lastUsedAt: now });
    }
    return {
      id: member.id,
      email: member.email,
      name: member.name,
      role: member.role,
      apiKeyId: apiKey.id,
    };
  }
}
