import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class LinkLarkGroupDto {
  @ApiProperty({ description: 'A group from the list of groups the bot is in' })
  @IsString()
  @Length(1, 255)
  chatId: string;
}
