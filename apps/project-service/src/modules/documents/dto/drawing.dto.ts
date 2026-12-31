import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsObject, Min } from 'class-validator';

export const MAX_SCENE_LENGTH = 1_000_000;

export class CreateDrawingDto {
  @ApiProperty({ description: 'Excalidraw elements and background colour' })
  @IsObject()
  scene: Record<string, unknown>;
}

export class UpdateDrawingDto extends CreateDrawingDto {
  @ApiProperty({ description: 'The version this change is based on' })
  @IsInt()
  @Min(0)
  baseVersion: number;
}
