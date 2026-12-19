import { Controller, Logger } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { BrandService } from './brands.service';

@Controller()
export class BrandsController {
  private readonly logger = new Logger(BrandsController.name);

  constructor(private readonly brandsService: BrandService) {}

  @GrpcMethod('ProductService', 'DeleteBrand')
  async deleteBrand(request: ProductProto.DeleteBrandRequest): Promise<ProductProto.DeleteResponse> {
    try {
      await this.brandsService.delete(request.id);
      return { success: true, message: 'Brand deleted successfully' };
    } catch (error) {
      if (error instanceof RpcException) {
        throw error;
      }
      throw new RpcException({ code: status.INTERNAL, message: 'Could not delete brand' });
    }
  }
  @GrpcMethod('ProductService', 'CreateBrand')
  async createBrand(request: ProductProto.CreateBrandRequest): Promise<ProductProto.BrandResponse> {
    try {
      const brand = await this.brandsService.create(request);
      return {
        success: true,
        message: 'Brand created successfully',
        brand: this.toProtoBrand(brand),
      };
    } catch (error) {
      if (error instanceof RpcException) {
        throw error;
      }
      throw new RpcException({ code: status.INTERNAL, message: 'Could not create brand' });
    }
  }

  @GrpcMethod('ProductService', 'GetBrandById')
  async getBrandById(request: ProductProto.GetBrandByIdRequest): Promise<ProductProto.BrandResponse> {
    try {
      const brand = await this.brandsService.getById(request.id);
      return { success: true, message: 'Brand retrieved successfully', brand: this.toProtoBrand(brand) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not get brand' });
    }
  }

  @GrpcMethod('ProductService', 'UpdateBrand')
  async updateBrand(request: ProductProto.UpdateBrandRequest): Promise<ProductProto.BrandResponse> {
    try {
      const brand = await this.brandsService.update(request);
      return { success: true, message: 'Brand updated successfully', brand: this.toProtoBrand(brand) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not update brand' });
    }
  }

  @GrpcMethod('ProductService', 'GetAllBrands')
  async getAllBrands(request: ProductProto.GetAllBrandsRequest): Promise<ProductProto.BrandListResponse> {
    try {
      const result = await this.brandsService.getAll(request);
      return {
        success: true,
        brands: result.brands.map((brand) => ({
          id: brand.id,
          name: brand.name,
          slug: brand.slug,
          logo: brand.image,
          description: brand.description,
          status: this.toProtoStatus(brand.status),
          createdAt: brand.created_at.toISOString(),
          updatedAt: brand.updated_at.toISOString(),
        })),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    } catch (error) {
      if (error instanceof RpcException) {
        throw error;
      }
      this.logger.error(
        'Failed to get brands',
        error instanceof Error ? error.stack : String(error),
      );
      throw new RpcException({ code: status.INTERNAL, message: 'Could not get brands' });
    }
  }

  private toProtoStatus(value: number): ProductProto.ProductStatus {
    switch (value) {
      case 0:
      case 2:
      case 3:
        return ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE;
      case 3:
        return ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT;
      default:
        return ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
    }
  }

  private toProtoBrand(brand: {
    id: string; name: string; slug: string; image: string; description: string;
    status: number; created_at: Date; updated_at: Date;
  }): ProductProto.Brand {
    return {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      logo: brand.image,
      description: brand.description,
      status: this.toProtoStatus(brand.status),
      createdAt: brand.created_at.toISOString(),
      updatedAt: brand.updated_at.toISOString(),
    };
  }
}
