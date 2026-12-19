import { Controller } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { TagsService } from './tags.service';

@Controller()
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @GrpcMethod('ProductService', 'CreateTag')
  async create(request: ProductProto.CreateTagRequest): Promise<ProductProto.TagResponse> {
    return this.respond('Tag created successfully', await this.tagsService.create(request));
  }

  @GrpcMethod('ProductService', 'GetTagById')
  async getById(request: ProductProto.GetTagByIdRequest): Promise<ProductProto.TagResponse> {
    return this.respond('Tag retrieved successfully', await this.tagsService.getById(request.id));
  }

  @GrpcMethod('ProductService', 'GetAllTags')
  async getAll(request: ProductProto.GetAllTagsRequest): Promise<ProductProto.TagListResponse> {
    try {
      const tags = await this.tagsService.getAll(request);
      return { success: true, tags: tags.map((tag) => this.toProto(tag)) };
    } catch (error) {
      this.rethrow(error, 'Could not get tags');
    }
  }

  @GrpcMethod('ProductService', 'UpdateTag')
  async update(request: ProductProto.UpdateTagRequest): Promise<ProductProto.TagResponse> {
    return this.respond('Tag updated successfully', await this.tagsService.update(request));
  }

  @GrpcMethod('ProductService', 'DeleteTag')
  async remove(request: ProductProto.DeleteTagRequest): Promise<ProductProto.DeleteResponse> {
    try {
      await this.tagsService.softDelete(request.id);
      return { success: true, message: 'Tag deleted successfully' };
    } catch (error) {
      this.rethrow(error, 'Could not delete tag');
    }
  }

  private respond(message: string, tag: Parameters<TagsController['toProto']>[0]): ProductProto.TagResponse {
    return { success: true, message, tag: this.toProto(tag) };
  }

  private toProto(tag: { id: string; name: string; slug: string; is_active: boolean; created_at: Date; updated_at: Date }): ProductProto.Tag {
    return {
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      isActive: tag.is_active,
      createdAt: tag.created_at.toISOString(),
      updatedAt: tag.updated_at.toISOString(),
    };
  }

  private rethrow(error: unknown, fallbackMessage: string): never {
    if (error instanceof RpcException) throw error;
    throw new RpcException({ code: status.INTERNAL, message: fallbackMessage });
  }
}
