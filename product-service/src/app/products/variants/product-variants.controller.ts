import { Controller } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { ProductVariantsService } from './product-variants.service';

@Controller()
export class ProductVariantsController {
  constructor(private readonly productVariantsService: ProductVariantsService) {}

  @GrpcMethod('ProductService', 'CreateProductVariant')
  async createProductVariant(request: ProductProto.CreateProductVariantRequest): Promise<ProductProto.ProductVariantResponse> {
    try {
      const variant = await this.productVariantsService.create(request);
      return { success: true, message: 'Product variant created successfully', variant: this.toProtoVariant(variant) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not create product variant' });
    }
  }

  @GrpcMethod('ProductService', 'GetProductVariants')
  async getProductVariants(request: ProductProto.GetProductVariantsRequest): Promise<ProductProto.ProductVariantListResponse> {
    try {
      const variants = await this.productVariantsService.getForProduct(request.productId);
      return { success: true, variants: variants.map((variant) => this.toProtoVariant(variant)) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not get product variants' });
    }
  }

  @GrpcMethod('ProductService', 'UpdateProductVariant')
  async updateProductVariant(request: ProductProto.UpdateProductVariantRequest): Promise<ProductProto.ProductVariantResponse> {
    try {
      const variant = await this.productVariantsService.update(request);
      return { success: true, message: 'Product variant updated successfully', variant: this.toProtoVariant(variant) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not update product variant' });
    }
  }

  private toProtoVariant(variant: {
    id: string; product_id: string; sku: string; barcode: string; price: { toString(): string };
    sale_price: { toString(): string }; cost_price: { toString(): string }; img_link: string;
    discount_amount: { toString(): string }; is_default: boolean; image_group_id: string | null; created_at: Date; updated_at: Date;
  }): ProductProto.ProductVariant {
    return {
      id: variant.id,
      productId: variant.product_id,
      sku: variant.sku,
      barcode: variant.barcode,
      price: variant.price.toString(),
      salePrice: variant.sale_price.toString(),
      costPrice: variant.cost_price.toString(),
      imgLink: variant.img_link,
      discountAmount: variant.discount_amount.toString(),
      isDefault: variant.is_default,
      imageGroupId: variant.image_group_id ?? '',
      isActive: true,
      attributes: [],
      createdAt: variant.created_at.toISOString(),
      updatedAt: variant.updated_at.toISOString(),
    };
  }
}
