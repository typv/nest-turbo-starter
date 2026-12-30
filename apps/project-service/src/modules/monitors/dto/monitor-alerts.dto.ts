import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsString } from 'class-validator';

/** Keeps the message readable; larger teams can tag the whole Lark group. */
const MAX_MENTIONS = 20;

export class UpdateMonitorAlertsDto {
  @ApiProperty({ type: [String], description: 'Members of the workspace to tag' })
  @IsArray()
  @ArrayMaxSize(MAX_MENTIONS)
  @ArrayUnique()
  @IsString({ each: true })
  mentionMemberIds: string[];

  @ApiProperty({ description: 'Tag everyone in the group (Lark only)' })
  // The global pipe converts types implicitly, which turns 'false' into true.
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  mentionAll: boolean;
}
