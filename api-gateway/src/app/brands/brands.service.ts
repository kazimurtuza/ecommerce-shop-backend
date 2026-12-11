import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { firstValueFrom } from 'rxjs';
import type { CreateBrandDto } from './dto/create-brand.dto';
import type { UpdateBrandDto } from './dto/update-brand.dto';

type BrandApiItem = {
  id: string;
  name: string;
  slug: string;
  logo: string;
  description: string;
  status: 0 | 1;
  createdAt: string;
  updatedAt: string;
};

type BrandApiResponse = { success: boolean; message: string; brand: BrandApiItem | undefined };
type BrandApiListResponse = { success: boolean; brands: BrandApiItem[]; total: number; page: number; limit: number };

@Injectable()
export class BrandsService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit(): void {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  async create(dto: CreateBrandDto): Promise<BrandApiResponse> {
    const response = await firstValueFrom(this.productGrpcService.createBrand({
      name: dto.name.trim(),
      slug: dto.slug.trim(),
      logo: dto.logo ?? '',
      description: dto.description ?? '',
      status: this.toProtoStatus(dto.status),
    }));
    return { success: response.success, message: response.message, brand: this.toApiBrand(response.brand) };
  }

  async list(status: 'all' | '0' | '1', page: number, limit: number, search: string): Promise<BrandApiListResponse> {
    const statusMap = {
      all: ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED,
      '0': ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE,
      '1': ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE,
    };
    const response = await firstValueFrom(this.productGrpcService.getAllBrands({ status: statusMap[status], page, limit, search }));
    return { ...response, brands: response.brands.map((brand) => this.toApiBrand(brand)!) };
  }

  async getById(id: string): Promise<BrandApiResponse> {
    const response = await firstValueFrom(this.productGrpcService.getBrandById({ id }));
    return { success: response.success, message: response.message, brand: this.toApiBrand(response.brand) };
  }

  async update(id: string, dto: UpdateBrandDto): Promise<BrandApiResponse> {
    const response = await firstValueFrom(this.productGrpcService.updateBrand({
      id,
      name: dto.name?.trim(),
      slug: dto.slug?.trim(),
      logo: dto.logo,
      description: dto.description,
      status: dto.status === undefined ? undefined : this.toProtoStatus(dto.status),
    }));
    return { success: response.success, message: response.message, brand: this.toApiBrand(response.brand) };
  }

  private toProtoStatus(value: 0 | 1): ProductProto.ProductStatus {
    return value === 0
      ? ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE
      : ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
  }

  private toApiBrand(brand: ProductProto.Brand | undefined): BrandApiItem | undefined {
    if (!brand) return undefined;
    return {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      logo: brand.logo,
      description: brand.description,
      status: brand.status === ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE ? 1 : 0,
      createdAt: brand.createdAt,
      updatedAt: brand.updatedAt,
    };
  }
}
