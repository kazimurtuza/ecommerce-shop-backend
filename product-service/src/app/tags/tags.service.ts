import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const tag = await this.prisma.tag.findFirst({ where: { id: normalizedId, deleted_at: null } });
    if (!tag) throw new RpcException({ code: status.NOT_FOUND, message: `Tag "${normalizedId}" not found` });
    return tag;
  }

  getAll(request: ProductProto.GetAllTagsRequest) {
    return this.prisma.tag.findMany({
      where: { deleted_at: null, ...(request.isActive !== undefined ? { is_active: request.isActive } : {}) },
      orderBy: { name: 'asc' },
    });
  }

  async create(request: ProductProto.CreateTagRequest) {
    const name = request.name?.trim();
    const slug = request.slug?.trim();
    if (!name || !slug) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name and slug are required' });
    try {
      return await this.prisma.tag.create({
        data: { name, slug, is_active: request.isActive ?? true },
      });
    } catch (error) {
      if (this.isUniqueError(error)) throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Tag slug already exists' });
      throw error;
    }
  }

  async update(request: ProductProto.UpdateTagRequest) {
    const id = request.id?.trim();
    if (!id) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const existing = await this.prisma.tag.findFirst({ where: { id, deleted_at: null }, select: { id: true } });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: `Tag "${id}" not found` });
    if (request.name !== undefined && !request.name.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name cannot be empty' });
    }
    if (request.slug !== undefined && !request.slug.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'slug cannot be empty' });
    }
    const data: { name?: string; slug?: string; is_active?: boolean } = {};
    if (request.name !== undefined) data.name = request.name.trim();
    if (request.slug !== undefined) data.slug = request.slug.trim();
    if (request.isActive !== undefined) data.is_active = request.isActive;
    try {
      return await this.prisma.tag.update({ where: { id }, data });
    } catch (error) {
      if (this.isUniqueError(error)) throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Tag slug already exists' });
      throw error;
    }
  }

  async softDelete(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const result = await this.prisma.tag.updateMany({
      where: { id: normalizedId, deleted_at: null },
      data: { deleted_at: new Date(), is_active: false },
    });
    if (result.count === 0) throw new RpcException({ code: status.NOT_FOUND, message: `Tag "${normalizedId}" not found` });
  }

  private isUniqueError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
