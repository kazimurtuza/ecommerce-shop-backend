import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import { ProductProto, toSlug } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BrandService {
  constructor(private readonly prisma: PrismaService) {}

  async create(request: ProductProto.CreateBrandRequest) {
    const name = request.name?.trim();
    if (!name) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name is required' });
    const slug = request.slug?.trim() || toSlug(name, 'brand');
    try {
      return await this.prisma.brand.create({
        data: {
          name,
          slug,
          image: request.logo ?? '',
          description: request.description ?? '',
          status: this.toDatabaseStatus(request.status),
        },
      });
    } catch (error) {
      this.throwBrandWriteError(error, slug);
    }
  }

  async update(request: ProductProto.UpdateBrandRequest) {
    const id = request.id?.trim();
    if (!id) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    if (request.name !== undefined && !request.name.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name cannot be empty' });
    }
    if (request.slug !== undefined && !request.slug.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'slug cannot be empty' });
    }

    const existing = await this.prisma.brand.findFirst({ where: { id, deleted_at: null } });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${id}" not found` });

    const data: Record<string, unknown> = {};
    if (request.name !== undefined) data.name = request.name.trim();
    if (request.slug !== undefined) data.slug = request.slug.trim();
    else if (request.name !== undefined) data.slug = toSlug(request.name.trim(), 'brand');
    if (request.logo !== undefined) data.image = request.logo;
    if (request.description !== undefined) data.description = request.description;
    if (request.status !== undefined) data.status = this.toDatabaseStatus(request.status);

    try {
      return await this.prisma.brand.update({ where: { id, deleted_at: null }, data });
    } catch (error) {
      this.throwBrandWriteError(error, typeof data.slug === 'string' ? data.slug : existing.slug);
    }
  }

  async getById(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const brand = await this.prisma.brand.findFirst({ where: { id: normalizedId, deleted_at: null } });
    if (!brand) throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${normalizedId}" not found` });
    return brand;
  }

  async getAll(request: ProductProto.GetAllBrandsRequest) {
    const page = request.page || 1;
    const limit = request.limit || 20;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'page must be positive and limit must be between 1 and 100' });
    }

    const where = {
      deleted_at: null,
      ...(request.status === ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED
        ? {}
        : { status: this.toDatabaseStatus(request.status) }),
      ...(request.search?.trim()
        ? {
            OR: [
              { name: { contains: request.search.trim(), mode: 'insensitive' as const } },
              { slug: { contains: request.search.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [brands, total] = await this.prisma.$transaction([
      this.prisma.brand.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.brand.count({ where }),
    ]);

    return { brands, total, page, limit };
  }

  async delete(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }

    const result = await this.prisma.brand.updateMany({
      where: { id: normalizedId, deleted_at: null },
      data: { deleted_at: new Date() },
    });

    if (result.count === 0) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Brand "${normalizedId}" not found` });
    }
  }

  private toDatabaseStatus(value: ProductProto.ProductStatus): number {
    switch (value) {
      case ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED:
      case ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE:
        return 1;
      case ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE:
      case ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT:
        return 0;
      default:
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid brand status' });
    }
  }

  private throwBrandWriteError(error: unknown, slug: string): never {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code: string }).code;
      if (code === 'P2002') throw new RpcException({ code: status.ALREADY_EXISTS, message: `Brand slug "${slug}" already exists` });
      if (code === 'P2025') throw new RpcException({ code: status.NOT_FOUND, message: 'Brand not found' });
    }
    throw error;
  }

}
