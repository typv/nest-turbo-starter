import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsString,
  IsTimeZone,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { AsSent } from './target.dto';

export class TargetNotificationsDto {
  @ApiProperty({
    type: [String],
    description: 'Linked groups that receive the messages about the target',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  groupIds: string[];

  @ApiProperty({ description: 'Whether the groups are also reminded at `times`' })
  @AsSent()
  @IsBoolean()
  remindersEnabled: boolean;

  @ApiProperty({
    example: ['09:00', '17:30'],
    description: 'Times of day in the time zone of the workspace',
  })
  @IsArray()
  @ArrayMaxSize(24)
  @ArrayUnique()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    each: true,
    message: 'each value in $property must be HH:mm',
  })
  times: string[];

  @ApiProperty({
    type: [String],
    description: 'Members that reminders tag in Lark groups',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  mentionMemberIds: string[];
}

export class TargetTimezoneDto {
  @ApiProperty({ example: 'Asia/Ho_Chi_Minh' })
  @IsTimeZone()
  @MaxLength(64)
  timezone: string;
}
