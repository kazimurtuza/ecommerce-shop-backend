import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { ProductProto } from '@org/shared';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  create(dto: CreateCategoryDto): Promise<ProductProto.CategoryResponse> {
    const request: ProductProto.CreateCategoryRequest = {
      parentId: dto.parent_id ?? '',
      name: dto.name.trim(),
      slug: dto.slug.trim(),
      description: dto.description ?? '',
      image: dto.image ?? '',
      status: this.toProtoStatus(dto.status),
      sortOrder: dto.sort_order ?? 0,
    };
    return firstValueFrom(this.productGrpcService.createCategory(request));
  }

  update(id: string, dto: UpdateCategoryDto): Promise<ProductProto.CategoryResponse> {
    const request: ProductProto.UpdateCategoryRequest = {
      id,
      parentId: dto.parent_id,
      name: dto.name?.trim(),
      slug: dto.slug?.trim(),
      description: dto.description,
      image: dto.image,
      status: dto.status === undefined ? undefined : this.toProtoStatus(dto.status),
      sortOrder: dto.sort_order,
    };
    return firstValueFrom(this.productGrpcService.updateCategory(request));
  }

  getCategory(id: string): Promise<ProductProto.CategoryResponse> {
    return firstValueFrom(this.productGrpcService.getCategoryById({ id }));
  }

  getMainCategories(): Promise<ProductProto.CategoryListResponse> {
    return firstValueFrom(this.productGrpcService.getAllCategories({
      includeChildren: false,
      status: ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED,
    }));
  }

  getCategories(status: 'all' | 'active' | 'inactive' | 'draft'): Promise<ProductProto.CategoryListResponse> {
    const statusMap = {
      all: ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED,
      active: ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE,
      inactive: ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE,
      draft: ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT,
    };
    return firstValueFrom(this.productGrpcService.getAllCategories({
      includeChildren: true,
      status: statusMap[status],
    }));
  }

  getChildCategories(parentId: string): Promise<ProductProto.CategoryListResponse> {
    return firstValueFrom(this.productGrpcService.getChildCategories({ parentId }));
  }



  private toProtoStatus(value: CreateCategoryDto['status']): ProductProto.ProductStatus {
    switch (value) {
      case 'draft':
        return ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT;
      case 'inactive':
        return ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE;
      default:
        return ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
    }
  }
}
