import { Controller } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { HomeSectionsService } from './home-sections.service';

@Controller()
export class HomeSectionsController {
  constructor(private readonly homeSectionsService: HomeSectionsService) {}

  @GrpcMethod('ProductService', 'CreateHomeSection')
  async create(request: ProductProto.CreateHomeSectionRequest): Promise<ProductProto.HomeSectionResponse> {
    try { return { success: true, message: 'Home section created successfully', section: this.toProto(await this.homeSectionsService.create(request)) }; }
    catch (error) { if (error instanceof RpcException) throw error; throw new RpcException({ code: status.INTERNAL, message: 'Could not create home section' }); }
  }

  @GrpcMethod('ProductService', 'GetHomeSections')
  async list(request: ProductProto.GetHomeSectionsRequest): Promise<ProductProto.HomeSectionListResponse> {
    try { return { success: true, sections: (await this.homeSectionsService.list(request.activeOnly)).map((section) => this.toProto(section)) }; }
    catch (error) { if (error instanceof RpcException) throw error; throw new RpcException({ code: status.INTERNAL, message: 'Could not get home sections' }); }
  }

  @GrpcMethod('ProductService', 'GetHomeSection')
  async getById(request: ProductProto.GetHomeSectionByIdRequest): Promise<ProductProto.HomeSectionResponse> {
    try { return { success: true, message: 'Home section retrieved successfully', section: this.toProto(await this.homeSectionsService.getById(request.id)) }; }
    catch (error) { if (error instanceof RpcException) throw error; throw new RpcException({ code: status.INTERNAL, message: 'Could not get home section' }); }
  }

  @GrpcMethod('ProductService', 'UpdateHomeSection')
  async update(request: ProductProto.UpdateHomeSectionRequest): Promise<ProductProto.HomeSectionResponse> {
    try { return { success: true, message: 'Home section updated successfully', section: this.toProto(await this.homeSectionsService.update(request)) }; }
    catch (error) { if (error instanceof RpcException) throw error; throw new RpcException({ code: status.INTERNAL, message: 'Could not update home section' }); }
  }

  @GrpcMethod('ProductService', 'DeleteHomeSection')
  async delete(request: ProductProto.DeleteHomeSectionRequest): Promise<ProductProto.DeleteResponse> {
    try { await this.homeSectionsService.delete(request.id); return { success: true, message: 'Home section deleted successfully' }; }
    catch (error) { if (error instanceof RpcException) throw error; throw new RpcException({ code: status.INTERNAL, message: 'Could not delete home section' }); }
  }

  private toProto(section: {
    id: string;
    title: string;
    layout_type: string;
    source_type: string;
    source_id: string | null;
    item_limit: number;
    sort_order: number;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
    items: Array<{
      id: string;
      section_id: string;
      product_id: string;
      sort_order: number;
      product: {
        id: string;
        name: string;
        img_url: string | null;
        category: { name: string };
        brand: { name: string } | null;
        variants: Array<{
          id: string;
          is_default: boolean;
          price: { toString(): string };
          sale_price: { toString(): string };
        }>;
      };
    }>;
  }): ProductProto.HomeSection {
    return {
      id: section.id,
      title: section.title,
      layoutType: section.layout_type,
      sourceType: section.source_type,
      sourceId: section.source_id ?? undefined,
      itemLimit: section.item_limit,
      sortOrder: section.sort_order,
      isActive: section.is_active,
      createdAt: section.created_at.toISOString(),
      updatedAt: section.updated_at.toISOString(),
      items: section.items.map((item) => {
        const defaultVariant = item.product.variants.find((variant) => variant.is_default);
        return {
          id: item.id,
          sectionId: item.section_id,
          productId: item.product_id,
          sortOrder: item.sort_order,
          variantId: defaultVariant?.id ?? '',
          name: item.product.name,
          price: defaultVariant?.price.toString() ?? '',
          salePrice: defaultVariant?.sale_price.toString() ?? '',
          categoryName: item.product.category.name,
          brand: item.product.brand?.name ?? '',
          imgUrl: item.product.img_url ?? undefined,
        };
      }),
    };
  }
}
