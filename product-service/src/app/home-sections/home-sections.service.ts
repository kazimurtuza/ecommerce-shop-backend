import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { PrismaService } from '../prisma/prisma.service';

const layouts = ['list_view', 'brand_slider', 'grid_2_col', 'grid_4_col'];
const sources = ['category', 'brand', 'featured', 'custom'];

@Injectable()
export class HomeSectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: ProductProto.CreateHomeSectionRequest) {
    await this.validate(dto);
    const data = {
      title: dto.title.trim(), layout_type: dto.layoutType, source_type: dto.sourceType,
      source_id: dto.sourceId || null, item_limit: dto.itemLimit || 10,
      sort_order: dto.sortOrder, is_active: dto.isActive,
    };
    try {
      return await this.prisma.homeSection.create({
        data: { ...data, items: { create: dto.items.map((item) => ({ product_id: item.productId, sort_order: item.sortOrder })) } },
        include: {
          items: {
            orderBy: { sort_order: 'asc' },
            include: {
              product: {
                include: {
                  category: { select: { name: true } },
                  brand: { select: { name: true } },
                  variants: {
                    include: { attribute_values: { include: { attribute: true, attribute_value: true } } },
                  },
                },
              },
            },
          },
        },
      });
    } catch (error) {
      this.throwDatabaseError(error);
    }
  }

  async list(activeOnly: boolean) {
    const sections = await this.prisma.homeSection.findMany({
      where: activeOnly ? { is_active: true } : undefined,
      include: {
        items: {
          where: { product: { status: 1 } },
          orderBy: { sort_order: 'asc' },
          include: {
            product: {
              include: {
                category: { select: { name: true } },
                brand: { select: { name: true } },
                variants: {
                  where: { is_default: true },
                  include: { attribute_values: { include: { attribute: true, attribute_value: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
    });
    return sections.map((section) => ({
      ...section,
      items: section.items.slice(0, section.item_limit),
    }));
  }

  async getById(id: string) {
    if (!id?.trim()) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const section = await this.prisma.homeSection.findUnique({
      where: { id },
      include: {
        items: {
          where: { product: { status: 1 } },
          orderBy: { sort_order: 'asc' },
          include: {
            product: {
              include: {
                category: { select: { name: true } },
                brand: { select: { name: true } },
                variants: {
                  where: { is_default: true },
                  include: {
                    attribute_values: {
                      include: { attribute: true, attribute_value: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!section) throw new RpcException({ code: status.NOT_FOUND, message: 'Home section not found' });
    return { ...section, items: section.items.slice(0, section.item_limit) };
  }

  async update(dto: ProductProto.UpdateHomeSectionRequest) {
    if (!dto.id?.trim()) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    const existing = await this.prisma.homeSection.findUnique({ where: { id: dto.id }, select: { id: true } });
    if (!existing) throw new RpcException({ code: status.NOT_FOUND, message: 'Home section not found' });
    const patch: Record<string, unknown> = {};
    if (dto.title !== undefined) { if (!dto.title.trim()) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'title cannot be empty' }); patch.title = dto.title.trim(); }
    if (dto.layoutType !== undefined) { if (!layouts.includes(dto.layoutType)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid layout_type' }); patch.layout_type = dto.layoutType; }
    if (dto.sourceType !== undefined) { if (!sources.includes(dto.sourceType)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid source_type' }); patch.source_type = dto.sourceType; }
    if (dto.sourceId !== undefined) patch.source_id = dto.sourceId || null;
    if (dto.itemLimit !== undefined) { if (dto.itemLimit < 1) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'item_limit must be positive' }); patch.item_limit = dto.itemLimit; }
    if (dto.sortOrder !== undefined) { if (dto.sortOrder < 0) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'sort_order must be non-negative' }); patch.sort_order = dto.sortOrder; }
    if (dto.isActive !== undefined) patch.is_active = dto.isActive;
    const current = await this.prisma.homeSection.findUnique({ where: { id: dto.id }, select: { source_type: true, source_id: true } });
    await this.validateSource(dto.sourceType ?? current!.source_type, dto.sourceId !== undefined ? dto.sourceId : current!.source_id ?? '');
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (dto.replaceItems) {
          await tx.sectionItem.deleteMany({ where: { section_id: dto.id } });
          if (dto.items.length) {
            await tx.sectionItem.createMany({ data: dto.items.map((item) => ({ section_id: dto.id, product_id: item.productId, sort_order: item.sortOrder })) });
          }
        }
        return tx.homeSection.update({
          where: { id: dto.id },
          data: patch,
          include: {
            items: {
              where: { product: { status: 1 } },
              orderBy: { sort_order: 'asc' },
              include: {
                product: {
                  include: {
                    category: { select: { name: true } },
                    brand: { select: { name: true } },
                    variants: {
                      where: { is_default: true },
                      include: {
                        attribute_values: {
                          include: { attribute: true, attribute_value: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        });
      });
    } catch (error) { this.throwDatabaseError(error); }
  }

  async delete(id: string) {
    if (!id?.trim()) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'id is required' });
    try { await this.prisma.homeSection.delete({ where: { id } }); }
    catch (error) { this.throwDatabaseError(error); }
  }

  private async validate(dto: ProductProto.CreateHomeSectionRequest) {
    if (!dto.title?.trim()) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'title is required' });
    if (!layouts.includes(dto.layoutType)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid layout_type' });
    if (!sources.includes(dto.sourceType)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid source_type' });
    if (dto.itemLimit < 1 || dto.sortOrder < 0) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'item_limit must be positive and sort_order non-negative' });
    await this.validateSource(dto.sourceType, dto.sourceId ?? '');
    if (dto.items.some((item) => !item.productId || item.sortOrder < 0)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'items require product_id and non-negative sort_order' });
  }

  private async validateSource(sourceType: string, sourceId: string) {
    if (sourceType && ((['category', 'brand'].includes(sourceType) && !sourceId) || (['featured', 'custom'].includes(sourceType) && sourceId))) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'source_id is required for category/brand and must be omitted for featured/custom' });
    }
    if (sourceId && sourceType === 'category' && !await this.prisma.category.findFirst({ where: { id: sourceId, deleted_at: null }, select: { id: true } })) {
      throw new RpcException({ code: status.NOT_FOUND, message: 'Source category not found' });
    }
    if (sourceId && sourceType === 'brand' && !await this.prisma.brand.findFirst({ where: { id: sourceId, deleted_at: null }, select: { id: true } })) {
      throw new RpcException({ code: status.NOT_FOUND, message: 'Source brand not found' });
    }
  }

  private throwDatabaseError(error: unknown): never {
    if (error instanceof RpcException) throw error;
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code: string }).code;
      if (code === 'P2025') throw new RpcException({ code: status.NOT_FOUND, message: 'Home section or referenced product not found' });
      if (code === 'P2002' || code === 'P2003') throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid or duplicate section item' });
    }
    throw new RpcException({ code: status.INTERNAL, message: 'Could not save home section' });
  }
}
