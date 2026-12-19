import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { ProductProto } from '@org/shared';
import { HomeSectionsService } from './home-sections.service';
import type { CreateHomeSectionDto, UpdateHomeSectionDto } from './dto/home-section.dto';

const layouts = ['list_view', 'brand_slider', 'grid_2_col', 'grid_4_col'];
const sources = ['category', 'brand', 'featured', 'custom'];

@Controller('home-sections')
export class HomeSectionsController {
  constructor(private readonly homeSectionsService: HomeSectionsService) {}

  @Post('create')
  create(@Body() dto: CreateHomeSectionDto): Promise<ProductProto.HomeSectionResponse> {
    this.validate(dto, true);
    return this.homeSectionsService.create(dto);
  }

  @Get()
  list(@Query('activeOnly') activeOnly?: string): Promise<ProductProto.HomeSectionListResponse> {
    if (activeOnly !== undefined && !['true', 'false'].includes(activeOnly)) {
      throw new BadRequestException('activeOnly must be true or false');
    }
    return this.homeSectionsService.list(activeOnly === 'true');
  }

  @Get(':id')
  getById(@Param('id') id: string): Promise<ProductProto.HomeSectionResponse> {
    if (!id?.trim()) throw new BadRequestException('id is required');
    return this.homeSectionsService.getById(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateHomeSectionDto,
  ): Promise<ProductProto.HomeSectionResponse> {
    return this.updateSection(id, dto);
  }

  @Patch()
  updateByQuery(
    @Query('id') id: string,
    @Body() dto: UpdateHomeSectionDto,
  ): Promise<ProductProto.HomeSectionResponse> {
    return this.updateSection(id, dto);
  }

  private updateSection(id: string, dto: UpdateHomeSectionDto): Promise<ProductProto.HomeSectionResponse> {
    if (!id?.trim()) throw new BadRequestException('id is required');
    this.validate(dto, false);
    return this.homeSectionsService.update(id, dto);
  }

  @Delete(':id')
  delete(@Param('id') id: string): Promise<ProductProto.DeleteResponse> {
    if (!id?.trim()) throw new BadRequestException('id is required');
    return this.homeSectionsService.delete(id);
  }

  private validate(dto: CreateHomeSectionDto | UpdateHomeSectionDto, creating: boolean) {
    if (creating && !dto.title?.trim()) {
      throw new BadRequestException('title is required');
    }
    if (dto.title !== undefined && !dto.title.trim()) {
      throw new BadRequestException('title cannot be empty');
    }
    if (dto.layoutType !== undefined && !layouts.includes(dto.layoutType)) {
      throw new BadRequestException(`layoutType must be one of: ${layouts.join(', ')}`);
    }
    if (dto.sourceType !== undefined && !sources.includes(dto.sourceType)) {
      throw new BadRequestException(`sourceType must be one of: ${sources.join(', ')}`);
    }
    if (dto.itemLimit !== undefined && (!Number.isInteger(dto.itemLimit) || dto.itemLimit < 1)) {
      throw new BadRequestException('itemLimit must be a positive integer');
    }
    if (dto.sortOrder !== undefined && (!Number.isInteger(dto.sortOrder) || dto.sortOrder < 0)) {
      throw new BadRequestException('sortOrder must be a non-negative integer');
    }
    if (
      dto.items !== undefined &&
      (!Array.isArray(dto.items) ||
        dto.items.some(
          (item) =>
            !item.productId?.trim() ||
            (item.sortOrder !== undefined && (!Number.isInteger(item.sortOrder) || item.sortOrder < 0)),
        ))
    ) {
      throw new BadRequestException('items must contain productId and an optional non-negative integer sortOrder');
    }
    const sourceType = dto.sourceType;
    const sourceId = dto.sourceId;
    if (sourceType && ((['category', 'brand'].includes(sourceType) && !sourceId?.trim()) || (['featured', 'custom'].includes(sourceType) && sourceId?.trim()))) {
      throw new BadRequestException(
        'sourceId is required for category/brand and omitted for featured/custom',
      );
    }
  }
}
