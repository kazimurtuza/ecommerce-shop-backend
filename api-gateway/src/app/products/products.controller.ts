import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { ProductProto } from '@org/shared';
import { ProductsService } from './products.service';
import type { CreateProductDto } from './dto/create-product.dto';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  list(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search = '',
    @Query('categoryId') categoryId = '',
    @Query('brandId') brandId = '',
    @Query('status') status = 'all',
  ) {
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestException('page must be a positive integer');
    }
    if (!Number.isInteger(limitNumber) || limitNumber < 1 || limitNumber > 100) {
      throw new BadRequestException('limit must be between 1 and 100');
    }
    if (!['all', 'draft', 'active', 'inactive'].includes(status)) {
      throw new BadRequestException('status must be all, draft, active, or inactive');
    }
    return this.productsService.list({
      page: pageNumber,
      limit: limitNumber,
      search,
      categoryId,
      brandId,
      status: status as 'all' | 'draft' | 'active' | 'inactive',
    });
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.getById(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ): Promise<ProductProto.ProductResponse> {
    let dto: CreateProductDto;
    try {
      const raw = typeof body?.data === 'string' ? body.data : body;
      dto = (typeof raw === 'string' ? JSON.parse(raw) : raw) as CreateProductDto;
    } catch {
      throw new BadRequestException('data must contain valid product JSON');
    }
    if (!dto || typeof dto !== 'object') throw new BadRequestException('Product data is required');
    if (!dto.name?.trim() || !dto.slug?.trim() || !dto.categoryId?.trim()) {
      throw new BadRequestException('name, slug and categoryId are required');
    }
    if (!Array.isArray(dto.variants) || dto.variants.length === 0) {
      throw new BadRequestException('at least one variant is required');
    }
    if (dto.tags !== undefined && (!Array.isArray(dto.tags) || dto.tags.some((tagId) => typeof tagId !== 'string'))) {
      throw new BadRequestException('tags must be an array of tag IDs');
    }
    if (dto.unitId !== undefined && (typeof dto.unitId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.unitId.trim()))) {
      throw new BadRequestException('unitId must be a valid unit UUID');
    }
    const defaultGroups = (dto.imageGroups ?? []).filter((group) => group.isDefault);
    if ((dto.imageGroups?.length ?? 0) > 0 && defaultGroups.length !== 1) {
      throw new BadRequestException('Exactly one image group must be marked as default');
    }
    if (dto.status !== undefined && !['draft', 'active', 'inactive'].includes(dto.status)) {
      throw new BadRequestException('status must be draft, active, or inactive');
    }
    return this.productsService.update(id, dto);
  }

  @Post('create')
  create(
    @Body() body: Record<string, unknown>,
  ): Promise<ProductProto.ProductResponse> {
    let dto: CreateProductDto;
    try {
      const raw = typeof body?.data === 'string' ? body.data : body;
      dto = (typeof raw === 'string' ? JSON.parse(raw) : raw) as CreateProductDto;
    } catch {
      throw new BadRequestException('data must contain valid product JSON');
    }
    if (!dto || typeof dto !== 'object') throw new BadRequestException('Product data is required');
    if (!dto?.name?.trim() || !dto?.slug?.trim() || !dto?.categoryId?.trim()) {
      throw new BadRequestException('name, slug and categoryId are required');
    }
    if (dto.tags !== undefined && (!Array.isArray(dto.tags) || dto.tags.some((id) => typeof id !== 'string'))) {
      throw new BadRequestException('tags must be an array of tag IDs');
    }
    if (dto.unitId !== undefined && (typeof dto.unitId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.unitId.trim()))) {
      throw new BadRequestException('unitId must be a valid unit UUID');
    }
    if (dto.status !== undefined && !['draft', 'active', 'inactive'].includes(dto.status)) {
      throw new BadRequestException('status must be draft, active, or inactive');
    }
    if (!Array.isArray(dto.variants) || dto.variants.length === 0) {
      throw new BadRequestException('at least one variant is required');
    }

    return this.productsService.create(dto);
  }

  @Post('images/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024 } }))
  uploadImage(
    @UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer },
    @Body() body: Record<string, unknown> = {},
  ) {
    if (!file) throw new BadRequestException('Image file is required in the "file" field');
    const primaryValue = body.is_primary ?? body.isPrimary;
    let isPrimary = false;
    if (primaryValue !== undefined) {
      if (primaryValue === true || primaryValue === 'true') isPrimary = true;
      else if (primaryValue !== false && primaryValue !== 'false') {
        throw new BadRequestException('is_primary must be true or false');
      }
    }
    return this.productsService.uploadImage(file, isPrimary);
  }

  @Delete('images/:id')
  deleteImage(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.deleteImage(id);
  }

  @Patch('images/:id/primary')
  setPrimaryImage(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.setPrimaryImage(id);
  }
}
