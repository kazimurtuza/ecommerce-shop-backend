import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ProductProto } from '@org/shared';
import { TagsService } from './tags.service';
import type { CreateTagDto } from './dto/create-tag.dto';
import type { UpdateTagDto } from './dto/update-tag.dto';

@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Post()
  create(@Body() dto: CreateTagDto): Promise<ProductProto.TagResponse> {
    if (!dto?.name?.trim() || !dto?.slug?.trim()) throw new BadRequestException('name and slug are required');
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }
    return this.tagsService.create(dto);
  }

  @Get()
  getAll(@Query('is_active') active?: string): Promise<ProductProto.TagListResponse> {
    if (active !== undefined && !['true', 'false'].includes(active)) {
      throw new BadRequestException('is_active must be true or false');
    }
    return this.tagsService.getAll(active === undefined ? undefined : active === 'true');
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string): Promise<ProductProto.TagResponse> {
    return this.tagsService.getById(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTagDto): Promise<ProductProto.TagResponse> {
    if (!dto || Object.keys(dto).length === 0) throw new BadRequestException('At least one tag field is required');
    if (dto.name !== undefined && !dto.name.trim()) throw new BadRequestException('name cannot be empty');
    if (dto.slug !== undefined && !dto.slug.trim()) throw new BadRequestException('slug cannot be empty');
    if (dto.is_active !== undefined && typeof dto.is_active !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }
    return this.tagsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<ProductProto.DeleteResponse> {
    return this.tagsService.remove(id);
  }
}
