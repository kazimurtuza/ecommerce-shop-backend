import { BadRequestException, Body, Controller, Post, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import type { ProductProto } from '@org/shared';
import { ProductsService } from './products.service';
import type { CreateProductDto } from './dto/create-product.dto';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post('create')
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: 3 * 1024 * 1024, files: 50 } }))
  create(
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files: Array<{ fieldname: string; originalname: string; mimetype: string; buffer: Buffer }> = [],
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
    if (dto.status !== undefined && !['draft', 'active', 'inactive'].includes(dto.status)) {
      throw new BadRequestException('status must be draft, active, or inactive');
    }
    if (!Array.isArray(dto.variants) || dto.variants.length === 0) {
      throw new BadRequestException('at least one variant is required');
    }

    return this.productsService.create(dto, files);
  }

  @Post('images/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024 } }))
  uploadImage(@UploadedFile() file?: { originalname: string; mimetype: string; buffer: Buffer }) {
    if (!file) throw new BadRequestException('Image file is required in the "file" field');
    return this.productsService.uploadImage(file);
  }
}
