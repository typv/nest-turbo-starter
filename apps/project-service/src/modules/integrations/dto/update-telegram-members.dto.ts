import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';

export class TelegramMemberDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  memberId: string;

  @ApiProperty({ example: '@an_nguyen', description: 'Empty to clear it' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().replace(/^@/, '') : value,
  )
  @IsString()
  @Matches(/^(?:[A-Za-z]\w{3,31})?$/, {
    message: 'A Telegram username has 4 to 32 letters, digits or underscores',
  })
  username: string;
}

export class UpdateTelegramMembersDto {
  @ApiProperty({ type: [TelegramMemberDto] })
  @IsArray()
  @ArrayUnique((member: TelegramMemberDto) => member.memberId)
  @ValidateNested({ each: true })
  @Type(() => TelegramMemberDto)
  members: TelegramMemberDto[];
}
