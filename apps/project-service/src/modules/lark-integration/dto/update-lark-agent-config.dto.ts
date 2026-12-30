import {
  AGENT_CONFIG_LIMITS,
  type AgentFollowUp,
  type AgentRule,
  type ChosenAccess,
  type LarkAgentConfig,
} from '@app/common/lark-agent/agent-config';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const NOT_BLANK = /\S/;

export class AgentRuleDto implements AgentRule {
  @ApiProperty()
  @IsString()
  @Length(1, 64)
  id: string;

  @ApiProperty()
  @IsString()
  @MaxLength(AGENT_CONFIG_LIMITS.ruleText)
  @Matches(NOT_BLANK, { message: 'A rule cannot be empty' })
  text: string;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class AgentTopicDto {
  @ApiProperty({
    description: 'Refuses messages outside the scope before the agent runs',
  })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  @MaxLength(AGENT_CONFIG_LIMITS.topicScope)
  @ValidateIf((topic: AgentTopicDto) => topic.enabled || Boolean(topic.scope))
  @Matches(NOT_BLANK, { message: 'The scope is required to limit the topic' })
  scope: string;

  @ApiProperty()
  @IsString()
  @MaxLength(AGENT_CONFIG_LIMITS.topicRefusal)
  @ValidateIf((topic: AgentTopicDto) => topic.enabled || Boolean(topic.refusal))
  @Matches(NOT_BLANK, { message: 'The refusal is required to limit the topic' })
  refusal: string;
}

export class AgentFollowUpDto implements AgentFollowUp {
  @ApiProperty()
  @IsString()
  @Length(1, 64)
  id: string;

  @ApiProperty({ description: 'Key of the tool, from the `tools` of the response' })
  @IsString()
  @IsNotEmpty()
  tool: string;

  @ApiProperty()
  @IsString()
  @MaxLength(AGENT_CONFIG_LIMITS.followUpInstruction)
  @Matches(NOT_BLANK, { message: 'A follow-up instruction cannot be empty' })
  instruction: string;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class UpdateLarkAgentConfigDto implements LarkAgentConfig {
  @ApiProperty({ description: 'Added to the locked part of the prompt' })
  @IsString()
  @MaxLength(AGENT_CONFIG_LIMITS.instructions)
  instructions: string;

  @ApiProperty({ type: [AgentRuleDto] })
  @IsArray()
  @ArrayMaxSize(AGENT_CONFIG_LIMITS.rules)
  @ArrayUnique((rule: AgentRuleDto) => rule?.id)
  @ValidateNested({ each: true })
  @Type(() => AgentRuleDto)
  rules: AgentRuleDto[];

  @ApiProperty({ type: AgentTopicDto })
  @IsObject()
  @ValidateNested()
  @Type(() => AgentTopicDto)
  topic: AgentTopicDto;

  // The keys and values of the two maps are checked against the catalog by the service.
  @ApiProperty({ description: '"allow", "confirm" or "deny" by tool key' })
  @IsObject()
  toolAccess: Record<string, ChosenAccess>;

  @ApiProperty({ description: 'Field names by tool key' })
  @IsObject()
  requiredFields: Record<string, string[]>;

  @ApiProperty({ type: [AgentFollowUpDto] })
  @IsArray()
  @ArrayMaxSize(AGENT_CONFIG_LIMITS.followUps)
  @ArrayUnique((entry: AgentFollowUpDto) => entry?.id)
  @ValidateNested({ each: true })
  @Type(() => AgentFollowUpDto)
  followUps: AgentFollowUpDto[];
}
