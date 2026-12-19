import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ProductProto } from '@org/shared';
import { UnitsService } from './units.service';
import type { CreateUnitDto } from './dto/create-unit.dto';
import type { UpdateUnitDto } from './dto/update-unit.dto';

@Controller('units')
export class UnitsController {
  constructor(private readonly unitsService: UnitsService) {}

  @Post()
  create(@Body() dto: CreateUnitDto): Promise<ProductProto.UnitResponse> {
    if (!dto?.name?.trim() || !dto?.symbol?.trim()) throw new BadRequestException('name and symbol are required');
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }
    return this.unitsService.create(dto);
  }

  @Get()
  getAll(@Query('is_active') active?: string): Promise<ProductProto.UnitListResponse> {
    if (active !== undefined && !['true', 'false'].includes(active)) {
      throw new BadRequestException('is_active must be true or false');
    }
    return this.unitsService.getAll(active === undefined ? undefined : active === 'true');
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string): Promise<ProductProto.UnitResponse> {
    return this.unitsService.getById(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUnitDto): Promise<ProductProto.UnitResponse> {
    if (!dto || Object.keys(dto).length === 0) throw new BadRequestException('At least one unit field is required');
    if (dto.name !== undefined && !dto.name.trim()) throw new BadRequestException('name cannot be empty');
    if (dto.symbol !== undefined && !dto.symbol.trim()) throw new BadRequestException('symbol cannot be empty');
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }
    return this.unitsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<ProductProto.DeleteResponse> {
    return this.unitsService.remove(id);
  }
}
