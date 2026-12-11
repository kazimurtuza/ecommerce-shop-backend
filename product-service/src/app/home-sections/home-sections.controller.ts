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

  private toProto(section: { id: string; title: string; layout_type: string; source_type: string; source_id: string | null; item_limit: number; sort_order: number; is_active: boolean; created_at: Date; updated_at: Date; items: Array<{ id: string; section_id: string; product_id: string; sort_order: number; product: { id: string; name: string; slug: string; description: string; category_id: string; category: { name: string }; brand_id: string | null; status: number; created_at: Date; updated_at: Date; variants: Array<{ id: string; product_id: string; sku: string; barcode: string; price: { toString(): string }; sale_price: { toString(): string }; cost_price: { toString(): string }; img_link: string; discount_amount: { toString(): string }; is_default: boolean; created_at: Date; updated_at: Date; attribute_values: Array<{ id: string; variant_id: string; attribute_id: string; attribute_value_id: string; attribute: { name: string }; attribute_value: { value: string } }> }> } }> }): ProductProto.HomeSection {
    return { id: section.id, title: section.title, layoutType: section.layout_type, sourceType: section.source_type, sourceId: section.source_id ?? undefined, itemLimit: section.item_limit, sortOrder: section.sort_order, isActive: section.is_active, createdAt: section.created_at.toISOString(), updatedAt: section.updated_at.toISOString(), items: section.items.map((item) => ({ id: item.id, sectionId: item.section_id, productId: item.product_id, sortOrder: item.sort_order, product: { id: item.product.id, name: item.product.name, slug: item.product.slug, description: item.product.description, categoryId: item.product.category_id, categoryName: item.product.category.name, brandId: item.product.brand_id ?? '', status: item.product.status === 3 ? ProductProto.ProductStatus.PRODUCT_STATUS_DRAFT : item.product.status === 2 ? ProductProto.ProductStatus.PRODUCT_STATUS_INACTIVE : ProductProto.ProductStatus.PRODUCT_STATUS_ACTIVE, createdAt: item.product.created_at.toISOString(), updatedAt: item.product.updated_at.toISOString(), variants: item.product.variants.map((variant) => ({ id: variant.id, productId: variant.product_id, sku: variant.sku, barcode: variant.barcode, price: variant.price.toString(), salePrice: variant.sale_price.toString(), costPrice: variant.cost_price.toString(), imgLink: variant.img_link, discountAmount: variant.discount_amount.toString(), isDefault: variant.is_default, isActive: true, createdAt: variant.created_at.toISOString(), updatedAt: variant.updated_at.toISOString(), attributes: variant.attribute_values.map((value) => ({ id: value.id, variantId: value.variant_id, attributeId: value.attribute_id, attributeName: value.attribute.name, attributeValueId: value.attribute_value_id, attributeValue: value.attribute_value.value })) })) } })) };
  }
}
