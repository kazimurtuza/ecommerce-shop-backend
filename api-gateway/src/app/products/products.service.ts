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

  async list(query: {
    page: number;
    limit: number;
    search: string;
    categoryId: string;
    brandId: string;
    status: 'all' | 'draft' | 'active' | 'inactive';
  }) {
    const statusMap = {
      all: ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED,
      draft: ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT,
      active: ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE,
      inactive: ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE,
    };
    const result = await firstValueFrom(this.productGrpcService.getAllProducts({
      ...query,
      status: statusMap[query.status],
    }));
    return {
      success: result.success,
      products: result.products.map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        category_id: product.categoryId,
        category_name: product.categoryName ?? null,
        brand_id: product.brandId,
        brand_name: product.brandName ?? null,
        unit_id: product.unitId ?? null,
        unit_symbol: product.unitSymbol ?? null,
        img_url: product.imgUrl ?? null,
        total_variants: product.variants.length,
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  async getById(id: string): Promise<ProductProto.ProductResponse> {
    return firstValueFrom(this.productGrpcService.getProductById({ id }));
  }

  async update(id: string, dto: CreateProductDto): Promise<ProductProto.ProductResponse> {
    return firstValueFrom(this.productGrpcService.updateProduct({
      id,
      name: dto.name!.trim(),
      slug: dto.slug!.trim(),
      description: dto.description ?? '',
      categoryId: dto.categoryId!.trim(),
      brandId: dto.brandId?.trim() ?? '',
      unitId: dto.unitId?.trim() ?? '',
      status: this.toProtoStatus(dto.status),
      tags: dto.tags ?? [],
      imageGroups: (dto.imageGroups ?? []).map((group) => ({
        name: group.name ?? '',
        groupKey: group.groupKey ?? '',
        isDefault: group.isDefault ?? false,
        images: (group.images ?? []).map((image) => ({
          productImageId: image.productImageId?.trim() ?? '',
          isPrimary: image.isPrimary ?? false,
          sortOrder: image.sortOrder ?? 0,
          processingStatus: image.processingStatus ?? 'pending',
        })),
      })),
      variants: dto.variants.map((variant) => ({
        sku: variant.sku ?? '',
        barcode: variant.barcode ?? '',
        price: variant.price ?? '',
        salePrice: variant.salePrice ?? '',
        costPrice: variant.costPrice ?? '',
        imgLink: variant.imgLink?.trim() || '',
        discountAmount: variant.discountAmount ?? '',
        isDefault: variant.isDefault ?? false,
        imageGroupKey: variant.imageGroupKey ?? '',
        attributes: (variant.attributes ?? []).map((attribute) => ({
          attributeId: attribute.attributeId ?? '',
          attributeValueId: attribute.attributeValueId ?? '',
        })),
      })),
    }));
  }

  async create(dto: CreateProductDto): Promise<ProductProto.ProductResponse> {
    const groupKeys = new Set<string>();
    const productImageIds = new Set<string>();
    for (const group of dto.imageGroups ?? []) {
      if (!group.groupKey || groupKeys.has(group.groupKey)) throw new BadRequestException('Image group keys must be present and unique');
      groupKeys.add(group.groupKey);
      const primaryCount = (group.images ?? []).filter((image) => image.isPrimary).length;
      if ((group.images?.length ?? 0) > 0 && primaryCount !== 1) {
        throw new BadRequestException(`Image group "${group.groupKey}" must have exactly one primary image`);
      }
      for (const image of group.images ?? []) {
        const id = image.productImageId?.trim();
        if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
          throw new BadRequestException('Each image requires a valid productImageId from the image upload API');
        }
        if (productImageIds.has(id)) throw new BadRequestException(`Product image "${id}" is listed more than once`);
        productImageIds.add(id);
      }
    }
    const defaultGroups = (dto.imageGroups ?? []).filter((group) => group.isDefault);
    if ((dto.imageGroups?.length ?? 0) > 0 && defaultGroups.length !== 1) {
      throw new BadRequestException('Exactly one image group must be marked as default');
    }

    const imageGroups: ProductProto.ProductImageGroupInput[] = (dto.imageGroups ?? []).map((group) => ({
      name: group.name ?? '',
      groupKey: group.groupKey ?? '',
      isDefault: group.isDefault ?? false,
      images: (group.images ?? []).map((image) => ({
        productImageId: image.productImageId!.trim(),
        isPrimary: image.isPrimary ?? false,
        sortOrder: image.sortOrder ?? 0,
        processingStatus: image.processingStatus ?? 'pending',
      })),
    }));
    const request: ProductProto.CreateProductRequest = {
      name: dto.name!.trim(),
      slug: dto.slug!.trim(),
      description: dto.description ?? '',
      categoryId: dto.categoryId!.trim(),
      brandId: dto.brandId?.trim() ?? '',
      unitId: dto.unitId?.trim() ?? '',
      tags: dto.tags ?? [],
      status: this.toProtoStatus(dto.status),
      variants: dto.variants.map((variant) => ({
        sku: variant.sku ?? '',
        barcode: variant.barcode ?? '',
        price: variant.price ?? '',
        salePrice: variant.salePrice ?? '',
        costPrice: variant.costPrice ?? '',
        imgLink: variant.imgLink?.trim() || '',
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
    return firstValueFrom(this.productGrpcService.createProduct(request));
  }

  uploadImage(file: { originalname: string; mimetype: string; buffer: Buffer }, isPrimary = false): Promise<ProductProto.StoredProductImageResponse> {
    return firstValueFrom(this.productGrpcService.uploadAndSaveProductImage({
      filename: file.originalname,
      mimetype: file.mimetype,
      content: file.buffer,
      isPrimary,
    }));
  }

  deleteImage(id: string): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productGrpcService.deleteStoredProductImage({ id }));
  }

  setPrimaryImage(id: string): Promise<ProductProto.StoredProductImageResponse> {
    return firstValueFrom(this.productGrpcService.setProductImagePrimary({ id }));
  }

  private toProtoStatus(value?: ProductStatusInput): ProductProto.ProductStatus {
    switch (value) {
      case 'draft': return ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT;
      case 'inactive': return ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE;
      default: return ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
    }
  }
}
