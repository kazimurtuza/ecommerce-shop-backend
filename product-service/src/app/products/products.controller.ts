import { Controller, Logger } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { ProductsService } from './products.service';
import { CloudinaryService } from './cloudinary.service';

@Controller()
export class ProductsController {
  private readonly logger = new Logger(ProductsController.name);

  constructor(
    private readonly productsService: ProductsService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  @GrpcMethod('ProductService', 'UploadProductImage')
  async uploadProductImage(request: ProductProto.UploadProductImageRequest): Promise<ProductProto.UploadProductImageResponse> {
    try {
      const uploaded = await this.cloudinaryService.uploadProductImage(
        request.filename,
        request.mimetype,
        request.content,
      );
      return {
        secureUrl: uploaded.secure_url,
        publicId: uploaded.public_id,
        format: uploaded.format,
        bytes: uploaded.bytes,
      };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      const message = error instanceof Error ? error.message : 'Could not upload product image';
      throw new RpcException({ code: status.INTERNAL, message });
    }
  }

  @GrpcMethod('ProductService', 'UploadAndSaveProductImage')
  async uploadAndSaveProductImage(request: ProductProto.UploadProductImageRequest): Promise<ProductProto.StoredProductImageResponse> {
    let uploaded: { secure_url: string; public_id: string } | undefined;
    try {
      uploaded = await this.cloudinaryService.uploadProductImage(request.filename, request.mimetype, request.content);
      const image = await this.productsService.createStandaloneImage({
        storage_path: uploaded.secure_url,
        original_filename: request.filename,
        is_primary: request.isPrimary ?? false,
      });
      return {
        success: true,
        message: 'Product image uploaded and saved successfully',
        productImage: {
          id: image.id,
          imageGroupId: image.image_group_id ?? undefined,
          storagePath: image.storage_path,
          originalFilename: image.original_filename,
          isPrimary: image.is_primary,
          sortOrder: image.sort_order,
          processingStatus: image.processing_status,
          createdAt: image.created_at.toISOString(),
          updatedAt: image.updated_at.toISOString(),
        },
      };
    } catch (error) {
      if (uploaded) {
        try {
          await this.cloudinaryService.deleteProductImage(uploaded.public_id);
        } catch (cleanupError) {
          this.logger.error('Could not clean up image after database save failed', cleanupError instanceof Error ? cleanupError.stack : String(cleanupError));
        }
      }
      if (error instanceof RpcException) throw error;
      this.logger.error('Could not upload and save product image', error instanceof Error ? error.stack : String(error));
      throw new RpcException({ code: status.INTERNAL, message: 'Could not upload and save product image' });
    }
  }

  @GrpcMethod('ProductService', 'DeleteStoredProductImage')
  async deleteStoredProductImage(request: ProductProto.DeleteStoredProductImageRequest): Promise<ProductProto.DeleteResponse> {
    try {
      const image = await this.productsService.getProductImageById(request.id);
      await this.cloudinaryService.deleteProductImageByUrl(image.storage_path);
      await this.productsService.deleteProductImageById(request.id);
      return { success: true, message: 'Product image deleted successfully' };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      this.logger.error('Could not delete product image', error instanceof Error ? error.stack : String(error));
      throw new RpcException({ code: status.INTERNAL, message: 'Could not delete product image' });
    }
  }

  @GrpcMethod('ProductService', 'SetProductImagePrimary')
  async setProductImagePrimary(request: ProductProto.SetProductImagePrimaryRequest): Promise<ProductProto.StoredProductImageResponse> {
    try {
      const image = await this.productsService.setProductImagePrimary(request.id);
      return {
        success: true,
        message: 'Primary product image updated successfully',
        productImage: {
          id: image.id,
          imageGroupId: image.image_group_id ?? undefined,
          storagePath: image.storage_path,
          originalFilename: image.original_filename,
          isPrimary: image.is_primary,
          sortOrder: image.sort_order,
          processingStatus: image.processing_status,
          createdAt: image.created_at.toISOString(),
          updatedAt: image.updated_at.toISOString(),
        },
      };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      this.logger.error('Could not set primary product image', error instanceof Error ? error.stack : String(error));
      throw new RpcException({ code: status.INTERNAL, message: 'Could not set primary product image' });
    }
  }

  @GrpcMethod('ProductService', 'RemoveCloudinaryImage')
  async removeCloudinaryImage(request: ProductProto.RemoveCloudinaryImageRequest): Promise<ProductProto.RemoveCloudinaryImageResponse> {
    await this.cloudinaryService.deleteProductImage(request.publicId);
    return { success: true };
  }

  @GrpcMethod('ProductService', 'CreateProduct')
  async createProduct(request: ProductProto.CreateProductRequest): Promise<ProductProto.ProductResponse> {
    try {
      const product = await this.productsService.create(request);
      return { success: true, message: 'Product created successfully', product: this.toProtoProduct(product) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      this.logger.error(
        'Failed to create product',
        error instanceof Error ? error.stack : String(error),
      );
      throw new RpcException({ code: status.INTERNAL, message: 'Could not create product' });
    }
  }

  @GrpcMethod('ProductService', 'UpdateProduct')
  async updateProduct(request: ProductProto.UpdateProductRequest): Promise<ProductProto.ProductResponse> {
    try {
      const product = await this.productsService.update(request);
      return { success: true, message: 'Product updated successfully', product: this.toProtoProduct(product) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      this.logger.error('Failed to update product', error instanceof Error ? error.stack : String(error));
      throw new RpcException({ code: status.INTERNAL, message: 'Could not update product' });
    }
  }

  @GrpcMethod('ProductService', 'GetProductById')
  async getProductById(request: ProductProto.GetProductByIdRequest): Promise<ProductProto.ProductResponse> {
    try {
      const product = await this.productsService.getById(request.id);
      return { success: true, message: 'Product retrieved successfully', product: this.toProtoProduct(product) };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      throw new RpcException({ code: status.INTERNAL, message: 'Could not get product' });
    }
  }

  @GrpcMethod('ProductService', 'GetAllProducts')
  async getAllProducts(request: ProductProto.GetAllProductsRequest): Promise<ProductProto.ProductListResponse> {
    try {
      const result = await this.productsService.getAll(request);
      return {
        success: true,
        products: result.products.map((product) => this.toProtoProduct(product)),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    } catch (error) {
      if (error instanceof RpcException) throw error;
      this.logger.error(
        'Failed to get products',
        error instanceof Error ? error.stack : String(error),
      );
      throw new RpcException({ code: status.INTERNAL, message: 'Could not get products' });
    }
  }

  private toProtoProduct(product: {
    id: string; name: string; slug: string; description: string; img_url: string | null; category_id: string; brand_id: string | null; unit_id: string | null;
    category?: { name: string };
    brand?: { name: string } | null;
    unit?: { symbol: string } | null;
    status: number; created_at: Date; updated_at: Date;
    tags?: Array<{ tag_id: string }>;
    image_groups: Array<{
      id: string; product_id: string; name: string; group_key: string; is_default: boolean;
      created_at: Date; updated_at: Date;
      images: Array<{
        id: string; image_group_id: string; storage_path: string; original_filename: string;
        is_primary: boolean; sort_order: number; processing_status: string; created_at: Date; updated_at: Date;
      }>;
    }>;
    variants: Array<{
      id: string; product_id: string; sku: string; barcode: string; price: { toString(): string };
      sale_price: { toString(): string }; cost_price: { toString(): string }; img_link: string;
      discount_amount: { toString(): string }; is_default: boolean; image_group_id: string | null; created_at: Date; updated_at: Date;
      attribute_values: Array<{
        id: string; variant_id: string; attribute_id: string; attribute_value_id: string;
        attribute: { name: string }; attribute_value: { value: string };
      }>;
    }>;
  }): ProductProto.Product {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      imgUrl: product.img_url ?? undefined,
      categoryId: product.category_id,
      categoryName: product.category?.name,
      brandId: product.brand_id ?? '',
      brandName: product.brand?.name,
      unitId: product.unit_id ?? undefined,
      unitSymbol: product.unit?.symbol,
      tags: product.tags?.map((tag) => tag.tag_id) ?? [],
      status: this.toProtoStatus(product.status),
      variants: product.variants.map((variant) => this.toProtoVariant(variant)),
      imageGroups: product.image_groups.map((group) => ({
        id: group.id,
        productId: group.product_id,
        name: group.name,
        groupKey: group.group_key,
        isDefault: group.is_default,
        images: group.images.map((image) => ({
          id: image.id,
          imageGroupId: image.image_group_id,
          storagePath: image.storage_path,
          originalFilename: image.original_filename,
          isPrimary: image.is_primary,
          sortOrder: image.sort_order,
          processingStatus: image.processing_status,
          createdAt: image.created_at.toISOString(),
          updatedAt: image.updated_at.toISOString(),
        })),
        createdAt: group.created_at.toISOString(),
        updatedAt: group.updated_at.toISOString(),
      })),
      createdAt: product.created_at.toISOString(),
      updatedAt: product.updated_at.toISOString(),
    };
  }

  private toProtoVariant(variant: {
    id: string; product_id: string; sku: string; barcode: string; price: { toString(): string };
    sale_price: { toString(): string }; cost_price: { toString(): string }; img_link: string;
    discount_amount: { toString(): string }; is_default: boolean; image_group_id: string | null; created_at: Date; updated_at: Date;
    attribute_values: Array<{
      id: string; variant_id: string; attribute_id: string; attribute_value_id: string;
      attribute: { name: string }; attribute_value: { value: string };
    }>;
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
      attributes: (variant.attribute_values ?? []).map((item) => ({
        id: item.id,
        variantId: item.variant_id,
        attributeId: item.attribute_id,
        attributeName: item.attribute.name,
        attributeValueId: item.attribute_value_id,
        attributeValue: item.attribute_value.value,
      })),
      createdAt: variant.created_at.toISOString(),
      updatedAt: variant.updated_at.toISOString(),
    };
  }

  private toProtoStatus(value: number): ProductProto.ProductStatus {
    switch (value) {
      case 3: return ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT;
      case 2: return ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE;
      default: return ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE;
    }
  }
}
