import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(request: ProductProto.CreateProductRequest) {
    const name = request.name?.trim();
    const slug = request.slug?.trim();
    const categoryId = request.categoryId?.trim();
    const brandId = request.brandId?.trim();
    if (!name || !slug || !categoryId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name, slug and category_id are required' });
    }
    if (!request.variants?.length) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'At least one product variant is required' });
    }

    const imageGroups = request.imageGroups ?? [];
    const imageGroupKeys = new Set<string>();
    for (const group of imageGroups) {
      const key = group.groupKey?.trim();
      if (!group.name?.trim() || !key) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each image group requires a name and group_key' });
      }
      if (imageGroupKeys.has(key)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Duplicate image group key "${key}"` });
      }
      imageGroupKeys.add(key);
      for (const image of group.images ?? []) {
        if (!image.storagePath?.trim() || !image.originalFilename?.trim()) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each product image requires storage_path and original_filename' });
        }
      }
    }

    const [category, brand] = await Promise.all([
      this.prisma.category.findFirst({ where: { id: categoryId, deleted_at: null }, select: { id: true } }),
      brandId
        ? this.prisma.brand.findFirst({ where: { id: brandId, deleted_at: null }, select: { id: true } })
        : Promise.resolve(null),
    ]);
    if (!category) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Category "${categoryId}" not found` });
    }
    if (brandId && !brand) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${brandId}" not found` });
    }

    const variants = request.variants.map((variant) => {
      this.validateVariant(variant);
      return {
        sku: variant.sku.trim(),
        barcode: variant.barcode,
        price: variant.price,
        sale_price: variant.salePrice || '0',
        cost_price: variant.costPrice || '0',
        img_link: variant.imgLink,
        discount_amount: variant.discountAmount || '0',
        is_default: variant.isDefault,
        image_group_key: variant.imageGroupKey?.trim() || null,
        attribute_values: {
          create: (variant.attributes ?? []).map((attribute) => ({
            attribute_id: attribute.attributeId.trim(),
            attribute_value_id: attribute.attributeValueId.trim(),
          })),
        },
      };
    });

    for (const variant of variants) {
      if (variant.image_group_key && !imageGroupKeys.has(variant.image_group_key)) {
        throw new RpcException({
          code: status.INVALID_ARGUMENT,
          message: `Image group "${variant.image_group_key}" was not included in image_groups`,
        });
      }
    }

    const variantAttributes = request.variants.flatMap((variant) => variant.attributes ?? []);
    if (variantAttributes.length > 0) {
      const attributeValues = await this.prisma.attributeValue.findMany({
        where: {
          id: { in: [...new Set(variantAttributes.map((item) => item.attributeValueId.trim()))] },
          deleted_at: null,
          attribute: { deleted_at: null },
        },
        select: { id: true, attribute_id: true },
      });
      const validPairs = new Set(attributeValues.map((value) => `${value.attribute_id}:${value.id}`));
      for (const item of variantAttributes) {
        const attributeId = item.attributeId?.trim();
        const attributeValueId = item.attributeValueId?.trim();
        if (!attributeId || !attributeValueId || !validPairs.has(`${attributeId}:${attributeValueId}`)) {
          throw new RpcException({
            code: status.INVALID_ARGUMENT,
            message: `Attribute value "${attributeValueId || ''}" does not belong to attribute "${attributeId || ''}"`,
          });
        }
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            name,
            slug,
            description: request.description ?? '',
            category_id: categoryId,
            brand_id: brandId || null,
            status: this.toDatabaseStatus(request.status),
          },
          select: { id: true },
        });

        const imageGroupIds = new Map<string, string>();
        for (const group of imageGroups) {
          const groupKey = group.groupKey.trim();
          const createdGroup = await tx.productImageGroup.create({
            data: {
              product_id: product.id,
              name: group.name.trim(),
              group_key: groupKey,
              is_default: group.isDefault,
              images: {
                create: (group.images ?? []).map((image) => ({
                  storage_path: image.storagePath.trim(),
                  original_filename: image.originalFilename.trim(),
                  is_primary: image.isPrimary,
                  sort_order: image.sortOrder,
                  processing_status: image.processingStatus?.trim() || 'pending',
                })),
              },
            },
            select: { id: true },
          });
          imageGroupIds.set(groupKey, createdGroup.id);
        }

        for (const variant of variants) {
          const { image_group_key: imageGroupKey, ...variantData } = variant;
          await tx.productVariant.create({
            data: {
              ...variantData,
              product_id: product.id,
              image_group_id: imageGroupKey ? imageGroupIds.get(imageGroupKey) ?? null : null,
            },
          });
        }

        return tx.product.findUniqueOrThrow({
          where: { id: product.id },
          include: {
            image_groups: { include: { images: { orderBy: { sort_order: 'asc' } } } },
            variants: {
              include: {
                attribute_values: { include: { attribute: true, attribute_value: true } },
              },
            },
          },
        });
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Product slug already exists' });
      }
      throw error;
    }
  }

  async getById(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }
    const product = await this.prisma.product.findUnique({
      where: { id: normalizedId },
      include: {
        image_groups: { include: { images: { orderBy: { sort_order: 'asc' } } } },
        variants: {
          include: {
            attribute_values: { include: { attribute: true, attribute_value: true } },
          },
        },
      },
    });
    if (!product) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Product "${normalizedId}" not found` });
    }
    return product;
  }

  async getAll(request: ProductProto.GetAllProductsRequest) {
    const page = request.page || 1;
    const limit = request.limit || 20;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'page must be positive and limit must be between 1 and 100' });
    }

    const where = {
      ...(request.categoryId?.trim() ? { category_id: request.categoryId.trim() } : {}),
      ...(request.brandId?.trim() ? { brand_id: request.brandId.trim() } : {}),
      ...(request.status !== ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED
        ? { status: this.toDatabaseStatus(request.status) }
        : {}),
      ...(request.search?.trim()
        ? {
            OR: [
              { name: { contains: request.search.trim(), mode: 'insensitive' as const } },
              { slug: { contains: request.search.trim(), mode: 'insensitive' as const } },
              { description: { contains: request.search.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: {
          image_groups: { include: { images: { orderBy: { sort_order: 'asc' } } } },
          variants: {
            include: {
              attribute_values: { include: { attribute: true, attribute_value: true } },
            },
          },
        },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { products, total, page, limit };
  }

  private validateVariant(variant: ProductProto.ProductVariantInput) {
    if (!variant.sku?.trim() || !this.isNonNegativeDecimal(variant.price)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each variant requires a sku and a valid non-negative price' });
    }
    for (const attribute of variant.attributes ?? []) {
      if (!attribute.attributeId?.trim() || !attribute.attributeValueId?.trim()) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each variant attribute requires attributeId and attributeValueId' });
      }
    }
    for (const [field, value] of [
      ['sale_price', variant.salePrice],
      ['cost_price', variant.costPrice],
      ['discount_amount', variant.discountAmount],
    ] as const) {
      if (value && !this.isNonNegativeDecimal(value)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `${field} must be a valid non-negative amount` });
      }
    }
  }

  private isNonNegativeDecimal(value: string) {
    return value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
  }

  private toDatabaseStatus(value: ProductProto.ProductStatus) {
    switch (value) {
      case ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT:
        return 3;
      case ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE:
        return 2;
      case ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE:
      case ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED:
        return 1;
      default:
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid product status' });
    }
  }

  private isUniqueConstraintError(error: unknown): error is { code: string } {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
