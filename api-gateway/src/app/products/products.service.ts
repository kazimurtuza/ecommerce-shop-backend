import { BadRequestException, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { firstValueFrom } from 'rxjs';
import type { CreateProductDto, ProductStatusInput } from './dto/create-product.dto';

@Injectable()
export class ProductsService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  async create(
    dto: CreateProductDto,
    files: Array<{ fieldname: string; originalname: string; mimetype: string; buffer: Buffer }> = [],
  ): Promise<ProductProto.ProductResponse> {
    const filesByKey = new Map<string, (typeof files)[number]>();
    for (const file of files) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(file.fieldname) || filesByKey.has(file.fieldname)) {
        throw new BadRequestException('Image file fields must use unique upload keys (letters, numbers, _ or -)');
      }
      filesByKey.set(file.fieldname, file);
    }
    const groupKeys = new Set<string>();
    for (const group of dto.imageGroups ?? []) {
      if (!group.groupKey || groupKeys.has(group.groupKey)) throw new BadRequestException('Image group keys must be present and unique');
      groupKeys.add(group.groupKey);
      const primaryCount = (group.images ?? []).filter((image) => image.isPrimary).length;
      if ((group.images?.length ?? 0) > 0 && primaryCount !== 1) {
        throw new BadRequestException(`Image group "${group.groupKey}" must have exactly one primary image`);
      }
    }
    const defaultGroups = (dto.imageGroups ?? []).filter((group) => group.isDefault);
    if ((dto.imageGroups?.length ?? 0) > 0 && defaultGroups.length !== 1) {
      throw new BadRequestException('Exactly one image group must be marked as default');
    }

    const uploaded: ProductProto.UploadProductImageResponse[] = [];
    try {
      const imageGroups: ProductProto.ProductImageGroupInput[] = [];
      const primaryUrlByGroup = new Map<string, string>();
      for (const group of dto.imageGroups ?? []) {
        const images: ProductProto.ProductImageInput[] = [];
        for (const image of group.images ?? []) {
          let storagePath = image.storagePath ?? '';
          let originalFilename = image.originalFilename ?? '';
          if (image.uploadKey) {
            const file = filesByKey.get(image.uploadKey);
            if (!file) throw new BadRequestException(`Missing image file for uploadKey "${image.uploadKey}"`);
            filesByKey.delete(image.uploadKey);
            const result = await firstValueFrom(this.productGrpcService.uploadProductImage({
              filename: file.originalname,
              mimetype: file.mimetype,
              content: file.buffer,
            }));
            uploaded.push(result);
            storagePath = result.secureUrl;
            originalFilename = file.originalname;
          }
          if (!storagePath || !originalFilename) throw new BadRequestException('Each image requires an uploadKey or an existing storagePath and originalFilename');
          images.push({
            storagePath,
            originalFilename,
            isPrimary: image.isPrimary ?? false,
            sortOrder: image.sortOrder ?? 0,
            processingStatus: image.processingStatus ?? 'pending',
          });
          if (image.isPrimary) primaryUrlByGroup.set(group.groupKey ?? '', storagePath);
        }
        imageGroups.push({
          name: group.name ?? '', groupKey: group.groupKey ?? '', isDefault: group.isDefault ?? false, images,
        });
      }
      if (filesByKey.size) throw new BadRequestException(`Unmatched image file field: ${filesByKey.keys().next().value ?? ''}`);

      const request: ProductProto.CreateProductRequest = {
        name: dto.name!.trim(),
        slug: dto.slug!.trim(),
        description: dto.description ?? '',
        categoryId: dto.categoryId!.trim(),
        brandId: dto.brandId?.trim() ?? '',
        status: this.toProtoStatus(dto.status),
        variants: dto.variants.map((variant) => ({
          sku: variant.sku ?? '',
          barcode: variant.barcode ?? '',
          price: variant.price ?? '',
          salePrice: variant.salePrice ?? '',
          costPrice: variant.costPrice ?? '',
          imgLink: variant.imageGroupKey ? primaryUrlByGroup.get(variant.imageGroupKey) ?? '' : variant.imgLink ?? '',
          discountAmount: variant.discountAmount ?? '',
          isDefault: variant.isDefault ?? false,
          imageGroupKey: variant.imageGroupKey ?? '',
          attributes: (variant.attributes ?? []).map((attribute) => ({
            attributeId: attribute.attributeId ?? '',
            attributeValueId: attribute.attributeValueId ?? '',
          })),
        })),
        imageGroups,
      };
      return await firstValueFrom(this.productGrpcService.createProduct(request));
    } catch (error) {
      await Promise.all(uploaded.map(async ({ publicId }) => {
        try { await firstValueFrom(this.productGrpcService.removeCloudinaryImage({ publicId })); }
        catch (cleanupError) { console.error(`Could not clean up Cloudinary image ${publicId}`, cleanupError); }
      }));
      throw error;
    }
  }

  uploadImage(file: { originalname: string; mimetype: string; buffer: Buffer }): Promise<ProductProto.UploadProductImageResponse> {
    return firstValueFrom(this.productGrpcService.uploadProductImage({
      filename: file.originalname,
      mimetype: file.mimetype,
      content: file.buffer,
    }));
  }

  private toProtoStatus(value?: ProductStatusInput): ProductProto.ProductStatus {
    switch (value) {
      case 'draft': return ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT;
      case 'inactive': return ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE;
      default: return ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
    }
  }
}
