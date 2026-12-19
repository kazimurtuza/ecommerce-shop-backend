import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { ProductProto } from '@org/shared';
import type { CreateTagDto } from './dto/create-tag.dto';
import type { UpdateTagDto } from './dto/update-tag.dto';

@Injectable()
export class TagsService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  create(dto: CreateTagDto): Promise<ProductProto.TagResponse> {
    return firstValueFrom(this.productGrpcService.createTag({
      name: dto.name.trim(),
      slug: dto.slug.trim(),
      isActive: dto.is_active,
    }));
  }

  getAll(isActive?: boolean): Promise<ProductProto.TagListResponse> {
    return firstValueFrom(this.productGrpcService.getAllTags({ isActive }));
  }

  getById(id: string): Promise<ProductProto.TagResponse> {
    return firstValueFrom(this.productGrpcService.getTagById({ id }));
  }

  update(id: string, dto: UpdateTagDto): Promise<ProductProto.TagResponse> {
    return firstValueFrom(this.productGrpcService.updateTag({
      id,
      name: dto.name?.trim(),
      slug: dto.slug?.trim(),
      isActive: dto.is_active,
    }));
  }

  remove(id: string): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productGrpcService.deleteTag({ id }));
  }
}
