import { User } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DrawingsService } from './drawings.service';
import { CreateDrawingDto, UpdateDrawingDto } from './dto/drawing.dto';

@ApiTags('Documents')
@Controller('documents/:id/drawings')
export class DrawingsController {
  constructor(private readonly drawingsService: DrawingsService) {}

  @ApiOperation({ summary: 'Get a drawing of a page' })
  @Get(':drawingId')
  findOne(
    @Param('id') id: string,
    @Param('drawingId') drawingId: string,
    @User('id') memberId: string,
  ) {
    return this.drawingsService.findOne(id, drawingId, memberId);
  }

  @ApiOperation({ summary: 'Add a drawing to a page' })
  @Post()
  create(
    @Param('id') id: string,
    @Body() dto: CreateDrawingDto,
    @User('id') memberId: string,
  ) {
    return this.drawingsService.create(id, dto.scene, memberId);
  }

  @ApiOperation({ summary: 'Save a drawing' })
  @Patch(':drawingId')
  update(
    @Param('id') id: string,
    @Param('drawingId') drawingId: string,
    @Body() dto: UpdateDrawingDto,
    @User('id') memberId: string,
  ) {
    return this.drawingsService.update(id, drawingId, dto, memberId);
  }
}
