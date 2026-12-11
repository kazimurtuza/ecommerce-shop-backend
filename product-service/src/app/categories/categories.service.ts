import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import { PrismaService } from '../prisma/prisma.service';
import { ProductProto } from '@org/shared';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(id: string) {
    if (!id?.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }

    const category = await this.prisma.category.findFirst({ where: { id: id.trim(), deleted_at: null } });
    if (!category) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Category "${id}" not found` });
    }
    return category;
  }

  async getMainCategories() {
    return this.prisma.category.findMany({
      where: { parent_id: null, deleted_at: null },
      orderBy: { sort_order: 'asc' },
    });
  }

  async getCategories(request: ProductProto.GetAllCategoriesRequest) {
    const status = this.getDatabaseStatus(request.status);
    const categoryFilter = {
      deleted_at: null,
      ...(status !== undefined ? { status } : {}),
    };
    const parentFilter = request.parentId?.trim()
      ? { parent_id: request.parentId.trim() }
      : { parent_id: null };

    return this.prisma.category.findMany({
      where: { ...categoryFilter, ...parentFilter },
      include: {
        children: {
          where: categoryFilter,
          orderBy: { sort_order: 'asc' },
        },
      },
      orderBy: { sort_order: 'asc' },
    });
  }

  async getChildCategories(parentId: string) {
    if (!parentId?.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'parent_id is required' });
    }

    const parent = await this.prisma.category.findFirst({
      where: { id: parentId.trim(), deleted_at: null },
      select: { id: true },
    });
    if (!parent) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Parent category "${parentId}" not found` });
    }

    return this.prisma.category.findMany({
      where: { parent_id: parentId.trim(), deleted_at: null },
      orderBy: { sort_order: 'asc' },
    });
  }

  async create(dto: ProductProto.CreateCategoryRequest) {
    if (!dto.name?.trim() || !dto.slug?.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name and slug are required' });
    }
    if (!Number.isInteger(dto.sortOrder) || dto.sortOrder < 0) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'sort_order must be a non-negative integer' });
    }

    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentId, deleted_at: null },
        select: { id: true },
      });
      if (!parent) {
        throw new RpcException({ code: status.NOT_FOUND, message: `Parent category "${dto.parentId}" not found` });
      }
    }

    try {
      return await this.prisma.category.create({
        data: {
          parent_id: dto.parentId || null,
          name: dto.name.trim(),
          slug: dto.slug.trim(),
          description: dto.description,
          image: dto.image,
          status: this.toDatabaseStatus(dto.status),
          sort_order: dto.sortOrder,
        },
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Category slug already exists' });
      }
      throw error;
    }
  }

  async update(dto: ProductProto.UpdateCategoryRequest) {
    const id = dto.id?.trim();
    if (!id) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });

    const existing = await this.prisma.category.findFirst({
      where: { id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: `Category "${id}" not found` });
    if (dto.name !== undefined && !dto.name.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name cannot be empty' });
    }
    if (dto.slug !== undefined && !dto.slug.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'slug cannot be empty' });
    }
    if (dto.sortOrder !== undefined && (!Number.isInteger(dto.sortOrder) || dto.sortOrder < 0)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'sort_order must be a non-negative integer' });
    }

    let parentId = dto.parentId?.trim() || null;
    if (dto.parentId !== undefined && parentId) {
      let ancestorId: string | null = parentId;
      while (ancestorId) {
        if (ancestorId === id) {
          throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'A category cannot be moved under itself or one of its descendants' });
        }
        const ancestor: { id: string; parent_id: string | null } | null = await this.prisma.category.findFirst({
          where: { id: ancestorId, deleted_at: null },
          select: { id: true, parent_id: true },
        });
        if (!ancestor) throw new RpcException({ code: status.NOT_FOUND, message: `Parent category "${ancestorId}" not found` });
        ancestorId = ancestor.parent_id;
      }
    }

    const data: Record<string, unknown> = {};
    if (dto.parentId !== undefined) data.parent_id = parentId;
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.slug !== undefined) data.slug = dto.slug.trim();
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.image !== undefined) data.image = dto.image;
    if (dto.status !== undefined) data.status = this.toDatabaseStatus(dto.status);
    if (dto.sortOrder !== undefined) data.sort_order = dto.sortOrder;

    try {
      return await this.prisma.category.update({ where: { id }, data });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Category slug already exists' });
      }
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
        throw new RpcException({ code: status.NOT_FOUND, message: `Category "${id}" not found` });
      }
      throw error;
    }
  }

  private toDatabaseStatus(value: ProductProto.ProductStatus): number {
    switch (value) {
      case ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE:
        return 2;
      case ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT:
        return 3;
      default:
        return 1;
    }
  }

  private getDatabaseStatus(value: ProductProto.ProductStatus): number | undefined {
    switch (value) {
      case ProductProto.ProductStatus.PRODUCT_STATUS_UNSPECIFIED:
        return undefined;
      case ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE:
        return 1;
      case ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE:
        return 2;
      case ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT:
        return 3;
      default:
        throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid category status filter' });
    }
  }
}
