import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const unit = await this.prisma.unit.findFirst({ where: { id: normalizedId, deleted_at: null } });
    if (!unit) throw new RpcException({ code: status.NOT_FOUND, message: `Unit "${normalizedId}" not found` });
    return unit;
  }

  getAll(request: ProductProto.GetAllUnitsRequest) {
    return this.prisma.unit.findMany({
      where: { deleted_at: null, ...(request.isActive !== undefined ? { is_active: request.isActive } : {}) },
      orderBy: { name: 'asc' },
    });
  }

  async create(request: ProductProto.CreateUnitRequest) {
    const name = request.name?.trim();
    const symbol = request.symbol?.trim();
    if (!name || !symbol) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name and symbol are required' });
    try {
      return await this.prisma.unit.create({
        data: { name, symbol, is_active: request.isActive ?? true },
      });
    } catch (error) {
      if (this.isUniqueError(error)) throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Unit name or symbol already exists' });
      throw error;
    }
  }

  async update(request: ProductProto.UpdateUnitRequest) {
    const id = request.id?.trim();
    if (!id) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const existing = await this.prisma.unit.findFirst({ where: { id, deleted_at: null }, select: { id: true } });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: `Unit "${id}" not found` });
    if (request.name !== undefined && !request.name.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'name cannot be empty' });
    }
    if (request.symbol !== undefined && !request.symbol.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'symbol cannot be empty' });
    }
    const data: { name?: string; symbol?: string; is_active?: boolean } = {};
    if (request.name !== undefined) data.name = request.name.trim();
    if (request.symbol !== undefined) data.symbol = request.symbol.trim();
    if (request.isActive !== undefined) data.is_active = request.isActive;
    try {
      return await this.prisma.unit.update({ where: { id }, data });
    } catch (error) {
      if (this.isUniqueError(error)) throw new RpcException({ code: status.ALREADY_EXISTS, message: 'Unit name or symbol already exists' });
      throw error;
    }
  }

  async softDelete(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const result = await this.prisma.unit.updateMany({
      where: { id: normalizedId, deleted_at: null },
      data: { deleted_at: new Date(), is_active: false },
    });
    if (result.count === 0) throw new RpcException({ code: status.NOT_FOUND, message: `Unit "${normalizedId}" not found` });
  }

  private isUniqueError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
