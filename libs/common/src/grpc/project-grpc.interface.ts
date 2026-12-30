import { Observable } from 'rxjs';

export interface ClaimIssueAssignmentNotificationsRequest {
  workerId: string;
  limit: number;
  leaseSeconds: number;
}

export interface IssueAssignmentDelivery {
  id: string;
  workspaceId: string;
  issueIdentifier: string;
  issueTitle: string;
  assigneeName: string;
  openId: string;
  appId: string;
  appSecretCiphertext: string;
  domain: string;
  groupChatId: string;
}

export interface ClaimIssueAssignmentNotificationsResponse {
  deliveries: IssueAssignmentDelivery[];
}

export interface AcknowledgeIssueAssignmentNotificationRequest {
  id: string;
  workerId: string;
}

export interface FailIssueAssignmentNotificationRequest {
  id: string;
  workerId: string;
  errorCode: string;
  retryable: boolean;
}

export interface IssueAssignmentNotificationResult {
  success: boolean;
}

export interface LarkCommandChannel {
  workspaceId: string;
  appId: string;
  appSecretCiphertext: string;
  domain: string;
  groupChatId: string;
}

export interface ListLarkCommandChannelsResponse {
  channels: LarkCommandChannel[];
}

export type LarkCommandErrorCode =
  | 'integration_unavailable'
  | 'sender_not_linked'
  | 'assignee_not_linked'
  | 'default_team_missing'
  | 'issue_not_found'
  | 'already_assigned'
  | 'invalid_title'
  | 'not_allowed'
  | 'blocked_by_policy'
  | 'missing_required_fields';

export interface ExecuteLarkCommandRequest {
  workspaceId: string;
  groupChatId: string;
  /** Lark message id: Lark redelivers events, and one message must run only once. */
  messageId: string;
  senderOpenId: string;
  action: 'create' | 'assign';
  assigneeOpenId?: string;
  title?: string;
  description?: string;
  issueIdentifier?: string;
}

export interface ExecuteLarkCommandResponse {
  status: 'ok' | 'duplicate' | 'rejected';
  errorCode?: LarkCommandErrorCode;
  issueIdentifier?: string;
  issueTitle?: string;
  issueUrl?: string;
  assigneeName?: string;
  assigneeOpenId?: string;
}

export type LarkAgentErrorCode =
  | 'integration_unavailable'
  | 'sender_not_linked'
  | 'not_allowed'
  | 'agent_disabled'
  | 'agent_daily_limit';

export interface BeginLarkAgentTurnRequest {
  workspaceId: string;
  groupChatId: string;
  messageId: string;
  senderOpenId: string;
  dailyLimit: number;
}

export interface LarkAgentMember {
  memberId: string;
  name: string;
  openId: string;
}

export interface BeginLarkAgentTurnResponse {
  status: 'ok' | 'duplicate' | 'rejected';
  errorCode?: LarkAgentErrorCode;
  /** Bearer token for mcp-server; never log it. */
  accessToken?: string;
  memberId?: string;
  memberName?: string;
  /** Base URL of this workspace in the web app, without a trailing slash. */
  workspaceUrl?: string;
  defaultTeamId?: string;
  defaultTeamName?: string;
  /** gRPC omits an empty list. */
  members?: LarkAgentMember[];
  /** JSON-encoded LarkAgentConfig of the workspace. */
  agentConfigJson?: string;
}

export interface ClaimIntegrationDeliveriesRequest {
  channel: string;
  workerId: string;
  limit: number;
  leaseSeconds: number;
}

export interface IntegrationDeliveryItem {
  eventType: string;
  /** JSON-encoded integration event payload snapshot. */
  payloadJson: string;
  createdAt: string;
}

export interface LarkAppCredentials {
  appId: string;
  appSecretCiphertext: string;
  domain: string;
}

export interface IntegrationDeliveryBundle {
  deliveryIds: string[];
  subscriptionId: string;
  destinationId: string;
  correlationId?: string;
  items: IntegrationDeliveryItem[];
  attempts: number;
  /** Set only for the `lark` channel. */
  lark?: LarkAppCredentials;
}

export interface ClaimIntegrationDeliveriesResponse {
  bundles?: IntegrationDeliveryBundle[];
}

export interface AcknowledgeIntegrationDeliveryRequest {
  deliveryIds: string[];
  workerId: string;
}

export interface FailIntegrationDeliveryRequest {
  deliveryIds: string[];
  workerId: string;
  errorCode: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
  disableSubscription?: boolean;
  /** Not the destination's fault: retry without an attempt limit. */
  keepRetrying?: boolean;
}

export interface IntegrationResult {
  success?: boolean;
  affected?: number;
}

export interface UpdateIntegrationDestinationRequest {
  channel: string;
  oldDestinationId: string;
  newDestinationId: string;
}

export interface MarkIntegrationDestinationRemovedRequest {
  channel: string;
  destinationId: string;
  errorCode: string;
}

export interface ConsumeIntegrationLinkCodeRequest {
  channel: string;
  code: string;
  destinationId: string;
  destinationName?: string;
}

export interface ConsumeIntegrationLinkCodeResponse {
  success?: boolean;
  scopeName?: string;
  errorCode?: string;
  scopeType?: string;
}

export interface ProjectGrpcService {
  claimIssueAssignmentNotifications(
    request: ClaimIssueAssignmentNotificationsRequest,
  ): Observable<ClaimIssueAssignmentNotificationsResponse>;
  acknowledgeIssueAssignmentNotification(
    request: AcknowledgeIssueAssignmentNotificationRequest,
  ): Observable<IssueAssignmentNotificationResult>;
  failIssueAssignmentNotification(
    request: FailIssueAssignmentNotificationRequest,
  ): Observable<IssueAssignmentNotificationResult>;
  listLarkCommandChannels(
    request: Record<string, never>,
  ): Observable<ListLarkCommandChannelsResponse>;
  executeLarkCommand(
    request: ExecuteLarkCommandRequest,
  ): Observable<ExecuteLarkCommandResponse>;
  beginLarkAgentTurn(
    request: BeginLarkAgentTurnRequest,
  ): Observable<BeginLarkAgentTurnResponse>;
  claimIntegrationDeliveries(
    request: ClaimIntegrationDeliveriesRequest,
  ): Observable<ClaimIntegrationDeliveriesResponse>;
  acknowledgeIntegrationDelivery(
    request: AcknowledgeIntegrationDeliveryRequest,
  ): Observable<IntegrationResult>;
  failIntegrationDelivery(
    request: FailIntegrationDeliveryRequest,
  ): Observable<IntegrationResult>;
  updateIntegrationDestination(
    request: UpdateIntegrationDestinationRequest,
  ): Observable<IntegrationResult>;
  markIntegrationDestinationRemoved(
    request: MarkIntegrationDestinationRemovedRequest,
  ): Observable<IntegrationResult>;
  consumeIntegrationLinkCode(
    request: ConsumeIntegrationLinkCodeRequest,
  ): Observable<ConsumeIntegrationLinkCodeResponse>;
}
