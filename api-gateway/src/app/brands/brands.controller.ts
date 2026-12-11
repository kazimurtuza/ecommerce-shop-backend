import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { BrandsService } from './brands.service';
import type { CreateBrandDto } from './dto/create-brand.dto';
import type { UpdateBrandDto } from './dto/update-brand.dto';

@Controller('brands')
export class BrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Post('create')
  create(@Body() dto: CreateBrandDto) {
    if (!dto?.name?.trim() || !dto?.slug?.trim()) {
      throw new BadRequestException('name and slug are required');
    }
    this.validateStatus(dto.status, true);
    return this.brandsService.create(dto);
  }

  @Get()
  list(
    @Query('status') status = 'all',
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search = '',
  ) {
    if (!['all', '0', '1'].includes(status)) {
      throw new BadRequestException('status must be all, 0 (inactive), or 1 (active)');
    }
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isInteger(pageNumber) || pageNumber < 1) throw new BadRequestException('page must be a positive integer');
    if (!Number.isInteger(limitNumber) || limitNumber < 1 || limitNumber > 100) {
      throw new BadRequestException('limit must be between 1 and 100');
    }
    return this.brandsService.list(status as 'all' | '0' | '1', pageNumber, limitNumber, search);
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandsService.getById(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBrandDto) {
    if (!dto || Object.keys(dto).length === 0) throw new BadRequestException('At least one brand field is required');
    if (dto.name !== undefined && !dto.name.trim()) throw new BadRequestException('name cannot be empty');
    if (dto.slug !== undefined && !dto.slug.trim()) throw new BadRequestException('slug cannot be empty');
    this.validateStatus(dto.status, false);
    return this.brandsService.update(id, dto);
  }

  private validateStatus(value: number | undefined, required: boolean): void {
    if ((required && value === undefined) || (value !== undefined && value !== 0 && value !== 1)) {
      throw new BadRequestException('status must be integer 0 (inactive) or 1 (active)');
    }
  }
}
