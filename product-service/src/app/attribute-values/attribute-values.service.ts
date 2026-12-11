import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import type { Prisma } from '../../generated/prisma';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AttributeValuesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(attributeId: string, value: string, metadataJson?: string) {
    const normalizedAttributeId = attributeId?.trim();
    const normalizedValue = value?.trim();
    if (!normalizedAttributeId || !normalizedValue) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'attribute_id and value are required' });
    }

    const attribute = await this.prisma.attribute.findUnique({
      where: { id: normalizedAttributeId, deleted_at: null },
      select: { id: true },
    });
    if (!attribute) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Attribute "${normalizedAttributeId}" not found` });
    }

    const duplicate = await this.prisma.attributeValue.findFirst({
      where: {
        attribute_id: normalizedAttributeId,
        value: normalizedValue,
        deleted_at: null,
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: `Value "${normalizedValue}" already exists for this attribute`,
      });
    }

    const metadata = this.parseMetadata(metadataJson);
    return this.prisma.attributeValue.create({
      data: {
        attribute_id: normalizedAttributeId,
        value: normalizedValue,
        ...(metadata === undefined ? {} : { metadata }),
      },
    });
  }

  async update(id: string, value?: string, metadataJson?: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }
    if (value !== undefined && !value.trim()) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'value must not be empty' });
    }
    if (value === undefined && metadataJson === undefined) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'value or metadata is required' });
    }
    const metadata = this.parseMetadata(metadataJson);

    const existing = await this.prisma.attributeValue.findFirst({ where: { id: normalizedId, deleted_at: null } });
    if (!existing) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Attribute value "${normalizedId}" not found` });
    }

    const normalizedValue = value?.trim();
    if (normalizedValue !== undefined) {
      const duplicate = await this.prisma.attributeValue.findFirst({
        where: {
          attribute_id: existing.attribute_id,
          value: normalizedValue,
          deleted_at: null,
          id: { not: normalizedId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new RpcException({
          code: status.ALREADY_EXISTS,
          message: `Value "${normalizedValue}" already exists for this attribute`,
        });
      }
    }

    return this.prisma.attributeValue.update({
      where: { id: normalizedId, deleted_at: null },
      data: {
        ...(value === undefined ? {} : { value: value.trim() }),
        ...(metadata === undefined ? {} : { metadata }),
      },
    });
  }

  async delete(id: string) {
    const normalizedId = id?.trim();
    if (!normalizedId) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    }

    const existing = await this.prisma.attributeValue.findFirst({
      where: { id: normalizedId, deleted_at: null },
      select: { id: true },
    });
    if (!existing) {
      throw new RpcException({ code: status.NOT_FOUND, message: `Attribute value "${normalizedId}" not found` });
    }

    await this.prisma.attributeValue.update({
      where: { id: normalizedId, deleted_at: null },
      data: { deleted_at: new Date() },
    });
  }

  private parseMetadata(metadataJson?: string): Prisma.InputJsonObject | undefined {
    if (metadataJson === undefined) return undefined;

    let metadata: unknown;
    try {
      metadata = JSON.parse(metadataJson);
    } catch {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'metadata must be valid JSON' });
    }
    if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'metadata must be a JSON object' });
    }
    return metadata as Prisma.InputJsonObject;
  }
}
