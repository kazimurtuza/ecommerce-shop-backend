import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { firstValueFrom } from 'rxjs';
import type { CreateHomeSectionDto, UpdateHomeSectionDto } from './dto/home-section.dto';

@Injectable()
export class HomeSectionsService implements OnModuleInit {
  private productService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  create(dto: CreateHomeSectionDto) {
    return firstValueFrom(this.productService.createHomeSection({
      title: dto.title,
      layoutType: dto.layoutType,
      sourceType: dto.sourceType,
      sourceId: dto.sourceId,
      itemLimit: dto.itemLimit ?? 10,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
      items: (dto.items ?? []).map((item) => ({ productId: item.productId, sortOrder: item.sortOrder ?? 0 })),
    }));
  }

  list(activeOnly: boolean): Promise<ProductProto.HomeSectionListResponse> {
    return firstValueFrom(this.productService.getHomeSections({ activeOnly }));
  }

  update(id: string, dto: UpdateHomeSectionDto) {
    return firstValueFrom(this.productService.updateHomeSection({
      id,
      title: dto.title,
      layoutType: dto.layoutType,
      sourceType: dto.sourceType,
      sourceId: dto.sourceId,
      itemLimit: dto.itemLimit,
      sortOrder: dto.sortOrder,
      isActive: dto.isActive,
      items: (dto.items ?? []).map((item) => ({ productId: item.productId, sortOrder: item.sortOrder ?? 0 })),
      replaceItems: dto.items !== undefined,
    }));
  }

  delete(id: string): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productService.deleteHomeSection({ id }));
  }
}
