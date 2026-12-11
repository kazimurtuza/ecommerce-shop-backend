import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProductVariantsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(request: ProductProto.CreateProductVariantRequest) {
    const productId = request.productId?.trim();
    if (!productId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'product_id is required' });
    }
    this.validateAmounts(request);
    const product = await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Product "${productId}" not found` });
    }

    return this.prisma.productVariant.create({
      data: {
        product_id: productId,
        sku: request.sku.trim(),
        barcode: request.barcode,
        price: request.price,
        sale_price: request.salePrice || '0',
        cost_price: request.costPrice || '0',
        img_link: request.imgLink,
        discount_amount: request.discountAmount || '0',
        is_default: request.isDefault,
      },
    });
  }

  async getForProduct(productId: string) {
    const normalizedId = productId?.trim();
    if (!normalizedId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'product_id is required' });
    }
    const product = await this.prisma.product.findUnique({ where: { id: normalizedId }, select: { id: true } });
    if (!product) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Product "${normalizedId}" not found` });
    }
    return this.prisma.productVariant.findMany({
      where: { product_id: normalizedId },
      orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
    });
  }

  async update(request: ProductProto.UpdateProductVariantRequest) {
    const id = request.id?.trim();
    if (!id) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }
    const existing = await this.prisma.productVariant.findUnique({
      where: { id },
      select: { id: true, product_id: true },
    });
    if (!existing) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Product variant "${id}" not found` });
    }

    const data: {
      sku?: string; barcode?: string; price?: string; sale_price?: string; cost_price?: string;
      img_link?: string; discount_amount?: string; is_default?: boolean; image_group_id?: string | null;
    } = {};
    if (request.sku !== undefined) data.sku = request.sku.trim();
    if (request.barcode !== undefined) data.barcode = request.barcode;
    if (request.price !== undefined) data.price = request.price;
    if (request.salePrice !== undefined) data.sale_price = request.salePrice;
    if (request.costPrice !== undefined) data.cost_price = request.costPrice;
    if (request.imgLink !== undefined) data.img_link = request.imgLink;
    if (request.discountAmount !== undefined) data.discount_amount = request.discountAmount;
    if (request.isDefault !== undefined) data.is_default = request.isDefault;
    if (request.imageGroupId !== undefined) {
      const imageGroupId = request.imageGroupId.trim();
      if (imageGroupId) {
        const group = await this.prisma.productImageGroup.findFirst({
          where: { id: imageGroupId, product_id: existing.product_id },
          select: { id: true },
        });
        if (!group) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'image_group_id must belong to the variant product' });
        }
        data.image_group_id = group.id;
      } else {
        data.image_group_id = null;
      }
    }

    if (request.price !== undefined && !this.isNonNegativeDecimal(request.price)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'price must be a valid non-negative amount' });
    }
    for (const [field, value] of [
      ['sale_price', request.salePrice],
      ['cost_price', request.costPrice],
      ['discount_amount', request.discountAmount],
    ] as const) {
      if (value !== undefined && !this.isNonNegativeDecimal(value)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `${field} must be a valid non-negative amount` });
      }
    }
    if (request.sku !== undefined && !request.sku.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'sku cannot be empty' });
    }

    return this.prisma.productVariant.update({ where: { id }, data });
  }

  private validateAmounts(request: ProductProto.CreateProductVariantRequest) {
    if (!request.sku?.trim() || !this.isNonNegativeDecimal(request.price)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'sku and a valid non-negative price are required' });
    }
    for (const [field, value] of [
      ['sale_price', request.salePrice],
      ['cost_price', request.costPrice],
      ['discount_amount', request.discountAmount],
    ] as const) {
      if (value && !this.isNonNegativeDecimal(value)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `${field} must be a valid non-negative amount` });
      }
    }
  }

  private isNonNegativeDecimal(value: string) {
    return value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
  }
}
