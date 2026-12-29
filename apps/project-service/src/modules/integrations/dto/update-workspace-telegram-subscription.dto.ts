import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateWorkspaceTelegramSubscriptionDto {
  @ApiProperty({
    enum: ['active', 'disabled'],
    description: 'Pause or resume notifications; also re-enables a group after fixing it',
  })
  @IsIn(['active', 'disabled'])
  status: 'active' | 'disabled';
}
