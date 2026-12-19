import { Injectable, Logger } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(request: ProductProto.CreateProductRequest) {
    const name = request.name?.trim();
    const slug = request.slug?.trim();
    const categoryId = request.categoryId?.trim();
    const brandId = request.brandId?.trim();
    const unitId = request.unitId?.trim();
    const tagIds = [...new Set((request.tags ?? []).map((id) => id.trim()))];
    if (!name || !slug || !categoryId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name, slug and category_id are required' });
    }
    if (!request.variants?.length) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'At least one product variant is required' });
    }

    const imageGroups = request.imageGroups ?? [];


    const imageGroupKeys = new Set<string>();
    const productImageIds = new Set<string>();
    for (const group of imageGroups) {
    //        this.logger.debug(`imageGroups: ${JSON.stringify(request.imageGroups, null, 2)}`);
    // return;
      const key = group.groupKey?.trim();
      if (!group.name?.trim() || !key) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each image group requires a name and group_key' });
      }
      if (imageGroupKeys.has(key)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Duplicate image group key "${key}"` });
      }
      imageGroupKeys.add(key);
      const primaryCount = (group.images ?? []).filter((image) => image.isPrimary).length;
      if ((group.images?.length ?? 0) > 0 && primaryCount !== 1) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Image group "${key}" must contain exactly one primary image` });
      }
      for (const image of group.images ?? []) {
        const imageId = image.productImageId?.trim();
        if (!imageId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imageId)) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each product image requires a valid product_image_id' });
        }
        if (productImageIds.has(imageId)) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Product image "${imageId}" is listed more than once` });
        }
        productImageIds.add(imageId);
      }
    }

    const [category, brand, unit] = await Promise.all([
      this.prisma.category.findFirst({ where: { id: categoryId, deleted_at: null }, select: { id: true } }),
      brandId
        ? this.prisma.brand.findFirst({ where: { id: brandId, deleted_at: null }, select: { id: true } })
        : Promise.resolve(null),
      unitId
        ? this.prisma.unit.findFirst({ where: { id: unitId, is_active: true, deleted_at: null }, select: { id: true } })
        : Promise.resolve(null),
    ]);
    if (!category) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Category "${categoryId}" not found` });
    }
    if (brandId && !brand) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${brandId}" not found` });
    }
    if (unitId && !unit) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Active unit "${unitId}" not found` });
    }
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (tagIds.some((id) => !uuidPattern.test(id))) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'tags must contain valid tag UUIDs' });
    }
    const tags = tagIds.length
      ? await this.prisma.tag.findMany({
          where: { id: { in: tagIds }, is_active: true, deleted_at: null },
          select: { id: true, name: true },
        })
      : [];
    if (tags.length !== tagIds.length) {
      const foundIds = new Set(tags.map((tag) => tag.id));
      const missingIds = tagIds.filter((id) => !foundIds.has(id));
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Active tags not found: ${missingIds.join(', ')}`,
      });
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
            unit_id: unitId || null,
            status: this.toDatabaseStatus(request.status),
          },
          select: { id: true },
        });

        if (tags.length > 0) {
          await tx.productTag.createMany({
            data: tags.map((tag) => ({ product_id: product.id, tag_id: tag.id, name: tag.name })),
          });
        }

        for (const group of imageGroups) {
          const groupKey = group.groupKey.trim();
          const createdGroup = await tx.productImageGroup.create({
            data: {
              product_id: product.id,
              name: group.name.trim(),
              group_key: groupKey,
              is_default: group.isDefault,
            },
            select: { id: true },
          });
          for (const image of group.images ?? []) {
            const imageId = image.productImageId.trim();
            const standaloneImage = await tx.productImage.findFirst({
              where: { id: imageId, image_group_id: null },
              select: { id: true },
            });
            if (!standaloneImage) {
              throw new RpcException({
                code: status.INVALID_ARGUMENT,
                message: `Product image "${imageId}" was not found or is already assigned to an image group`,
              });
            }
            await tx.productImage.update({
              where: { id: imageId },
              data: {
                image_group_id: createdGroup.id,
                is_primary: image.isPrimary,
                sort_order: image.sortOrder,
                processing_status: image.processingStatus?.trim() || 'pending',
              },
            });
          }
          const defaultImage = group.isDefault
            ? await tx.productImage.findFirst({
                where: { image_group_id: createdGroup.id, is_primary: true },
                select: { storage_path: true },
              })
            : null;
          if (group.isDefault && defaultImage) {
            await tx.product.update({
              where: { id: product.id },
              data: { img_url: defaultImage.storage_path },
            });
          }
        }

        for (const variant of variants) {
          const { image_group_key: imageGroupKey, ...variantData } = variant;
          const imageGroup = imageGroupKey
            ? await tx.productImageGroup.findFirst({
                where: { product_id: product.id, group_key: imageGroupKey },
              })
            : null;
          if (imageGroupKey && !imageGroup) {
            throw new RpcException({
              code: status.INVALID_ARGUMENT,
              message: `Image group "${imageGroupKey}" was not found for product "${product.id}"`,
            });
          }
          await tx.productVariant.create({
            data: {
              ...variantData,
              product_id: product.id,
              image_group_id: imageGroup?.id ?? null,
              img_link: variantData.img_link,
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
      }, { maxWait: 10_000, timeout: 30_000 });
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
        tags: { select: { tag_id: true } },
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

  async update(request: ProductProto.UpdateProductRequest) {
    const id = request.id?.trim();
    const name = request.name?.trim();
    const slug = request.slug?.trim();
    const categoryId = request.categoryId?.trim();
    const brandId = request.brandId?.trim();
    const unitId = request.unitId?.trim();
    const tagIds = [...new Set((request.tags ?? []).map((tagId) => tagId.trim()))];
    if (!id || !name || !slug || !categoryId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id, name, slug and category_id are required' });
    }
    if (!request.variants.length) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'At least one product variant is required' });
    }
    const existing = await this.prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: `Product "${id}" not found` });

    const [category, brand, unit] = await Promise.all([
      this.prisma.category.findFirst({ where: { id: categoryId, deleted_at: null }, select: { id: true } }),
      brandId ? this.prisma.brand.findFirst({ where: { id: brandId, deleted_at: null }, select: { id: true } }) : Promise.resolve(null),
      unitId ? this.prisma.unit.findFirst({ where: { id: unitId, is_active: true, deleted_at: null }, select: { id: true } }) : Promise.resolve(null),
    ]);
    if (!category) throw new RpcException({ code: status.NOT_FOUND, message: `Category "${categoryId}" not found` });
    if (brandId && !brand) throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${brandId}" not found` });
    if (unitId && !unit) throw new RpcException({ code: status.NOT_FOUND, message: `Active unit "${unitId}" not found` });
    for (const variant of request.variants) this.validateVariant(variant);

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (tagIds.some((tagId) => !uuidPattern.test(tagId))) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'tags must contain valid tag UUIDs' });
    }
    const tags = tagIds.length ? await this.prisma.tag.findMany({
      where: { id: { in: tagIds }, is_active: true, deleted_at: null },
      select: { id: true, name: true },
    }) : [];
    if (tags.length !== tagIds.length) throw new RpcException({ code: status.NOT_FOUND, message: 'One or more active tags were not found' });

    const attributes = request.variants.flatMap((variant) => variant.attributes ?? []);
    const values = attributes.length ? await this.prisma.attributeValue.findMany({
      where: {
        id: { in: [...new Set(attributes.map((attribute) => attribute.attributeValueId.trim()))] },
        deleted_at: null,
        attribute: { deleted_at: null },
      },
      select: { id: true, attribute_id: true },
    }) : [];
    const validValues = new Set(values.map((value) => `${value.attribute_id}:${value.id}`));
    if (attributes.some((attribute) => !validValues.has(`${attribute.attributeId.trim()}:${attribute.attributeValueId.trim()}`))) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'A variant attribute value does not belong to its attribute' });
    }

    const imageGroups = request.imageGroups ?? [];
    const groupKeys = new Set<string>();
    const imageIds = new Set<string>();
    const defaultGroups = imageGroups.filter((group) => group.isDefault);
    if (imageGroups.length && defaultGroups.length !== 1) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Exactly one image group must be marked as default' });
    }
    for (const group of imageGroups) {
      const key = group.groupKey?.trim();
      if (!group.name?.trim() || !key || groupKeys.has(key)) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each image group requires a unique name and group_key' });
      }
      groupKeys.add(key);
      const images = group.images ?? [];
      if (images.length && images.filter((image) => image.isPrimary).length !== 1) {
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Image group "${key}" must contain exactly one primary image` });
      }
      for (const image of images) {
        const imageId = image.productImageId?.trim();
        if (!imageId || !uuidPattern.test(imageId) || imageIds.has(imageId)) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Each product image must have a unique valid product_image_id' });
        }
        imageIds.add(imageId);
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingGroups = imageGroups.length
          ? await tx.productImageGroup.findMany({ where: { product_id: id }, select: { id: true } })
          : [];
        if (existingGroups.length) {
          const oldGroupIds = existingGroups.map((group) => group.id);
          await tx.productImage.updateMany({ where: { image_group_id: { in: oldGroupIds } }, data: { image_group_id: null } });
          await tx.productVariant.updateMany({ where: { product_id: id }, data: { image_group_id: null } });
          await tx.productImageGroup.deleteMany({ where: { product_id: id } });
        }
        const imageGroupIds = new Map<string, string>();
        let defaultImageUrl: string | null = null;
        for (const group of imageGroups) {
          const groupKey = group.groupKey.trim();
          const createdGroup = await tx.productImageGroup.create({
            data: { product_id: id, name: group.name.trim(), group_key: groupKey, is_default: group.isDefault },
            select: { id: true },
          });
          imageGroupIds.set(groupKey, createdGroup.id);
          for (const image of group.images ?? []) {
            const imageId = image.productImageId.trim();
            const availableImage = await tx.productImage.findFirst({ where: { id: imageId, image_group_id: null }, select: { id: true, storage_path: true } });
            if (!availableImage) {
              throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Product image "${imageId}" was not found or is assigned to another product` });
            }
            await tx.productImage.update({
              where: { id: imageId },
              data: {
                image_group_id: createdGroup.id,
                is_primary: image.isPrimary,
                sort_order: image.sortOrder,
                processing_status: image.processingStatus?.trim() || 'pending',
              },
            });
            if (group.isDefault && image.isPrimary) defaultImageUrl = availableImage.storage_path;
          }
        }
        await tx.product.update({
          where: { id },
          data: {
            name,
            slug,
            description: request.description ?? '',
            category_id: categoryId,
            brand_id: brandId || null,
            unit_id: unitId || null,
            status: this.toDatabaseStatus(request.status),
            ...(imageGroups.length ? { img_url: defaultImageUrl } : {}),
          },
        });
        await tx.productVariant.deleteMany({ where: { product_id: id } });
        await tx.productTag.deleteMany({ where: { product_id: id } });
        if (tags.length) {
          await tx.productTag.createMany({ data: tags.map((tag) => ({ product_id: id, tag_id: tag.id, name: tag.name })) });
        }
        for (const variant of request.variants) {
          const groupKey = variant.imageGroupKey?.trim();
          const imageGroupId = groupKey
            ? imageGroupIds.get(groupKey) ?? (await tx.productImageGroup.findFirst({
                where: { product_id: id, group_key: groupKey },
                select: { id: true },
              }))?.id
            : undefined;
          if (groupKey && !imageGroupId) {
            throw new RpcException({ code: status.INVALID_ARGUMENT, message: `Image group "${groupKey}" was not found for product "${id}"` });
          }
          await tx.productVariant.create({
            data: {
              product_id: id,
              sku: variant.sku.trim(),
              barcode: variant.barcode,
              price: variant.price,
              sale_price: variant.salePrice || '0',
              cost_price: variant.costPrice || '0',
              img_link: variant.imgLink,
              discount_amount: variant.discountAmount || '0',
              is_default: variant.isDefault,
              image_group_id: imageGroupId ?? null,
              attribute_values: {
                create: (variant.attributes ?? []).map((attribute) => ({
                  attribute_id: attribute.attributeId.trim(),
                  attribute_value_id: attribute.attributeValueId.trim(),
                })),
              },
            },
          });
        }
        return tx.product.findUniqueOrThrow({
          where: { id },
          include: {
            image_groups: { include: { images: { orderBy: { sort_order: 'asc' } } } },
            variants: { include: { attribute_values: { include: { attribute: true, attribute_value: true } } } },
          },
        });
      }, { maxWait: 10_000, timeout: 30_000 });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Product slug already exists' });
      }
      throw error;
    }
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
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
          unit: { select: { symbol: true } },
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

  async createStandaloneImage(input: { storage_path: string; original_filename: string; is_primary: boolean }) {
    return this.prisma.productImage.create({
      data: {
        image_group_id: null,
        storage_path: input.storage_path,
        original_filename: input.original_filename,
        is_primary: input.is_primary,
      },
    });
  }

  async getProductImageById(id: string) {
    const image = await this.prisma.productImage.findUnique({ where: { id } });
    if (!image) {
      throw new RpcException({ code: status.NOT_FOUND, message: 'Product image not found' });
    }
    return image;
  }

  async deleteProductImageById(id: string) {
    return this.prisma.productImage.delete({ where: { id } });
  }

  async setProductImagePrimary(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const image = await tx.productImage.findUnique({
        where: { id },
        include: { image_group: { select: { product_id: true, is_default: true } } },
      });
      if (!image) {
        throw new RpcException({ code: status.NOT_FOUND, message: 'Product image not found' });
      }
      if (!image.image_group_id || !image.image_group) {
        throw new RpcException({ code: status.FAILED_PRECONDITION, message: 'Product image must belong to an image group before it can be primary' });
      }

      await tx.productImage.updateMany({
        where: { image_group_id: image.image_group_id },
        data: { is_primary: false },
      });
      const updated = await tx.productImage.update({
        where: { id },
        data: { is_primary: true },
      });
      if (image.image_group.is_default) {
        await tx.product.update({
          where: { id: image.image_group.product_id },
          data: { img_url: updated.storage_path },
        });
      }
      return updated;
    });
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
