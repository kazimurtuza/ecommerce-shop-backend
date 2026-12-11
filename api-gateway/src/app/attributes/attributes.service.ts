import { ConflictException, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';
import { ProductProto } from '@org/shared';

@Injectable()
export class AttributesService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  createAttribute(request: ProductProto.CreateAttributeRequest): Promise<ProductProto.AttributeResponse> {
    return firstValueFrom(this.productGrpcService.createAttribute(request));
  }

  async getAllAttributes() {
    const response = await firstValueFrom(this.productGrpcService.getAllAttributes({}));
    return {
      ...response,
      attributes: response.attributes.map((attribute) => ({
        ...attribute,
        values: attribute.values.map(({ metadataJson, ...value }) => ({
          ...value,
          ...(metadataJson === undefined ? {} : { metadata: this.parseMetadata(metadataJson) }),
        })),
      })),
    };
  }

  updateAttribute(request: ProductProto.UpdateAttributeRequest): Promise<ProductProto.AttributeResponse> {
    return firstValueFrom(this.productGrpcService.updateAttribute(request));
  }

  deleteAttribute(request: ProductProto.DeleteAttributeRequest): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productGrpcService.deleteAttribute(request));
  }

  createAttributeValue(
    request: ProductProto.CreateAttributeValueRequest,
  ) {
    return firstValueFrom(this.productGrpcService.createAttributeValue(request))
      .then((response) => ({
        ...response,
        value: response.value && this.mapAttributeValue(response.value),
      }))
      .catch((error: unknown) => this.handleAttributeValueError(error));
  }

  updateAttributeValue(
    request: ProductProto.UpdateAttributeValueRequest,
  ) {
    return firstValueFrom(this.productGrpcService.updateAttributeValue(request))
      .then((response) => ({
        ...response,
        value: response.value && this.mapAttributeValue(response.value),
      }))
      .catch((error: unknown) => this.handleAttributeValueError(error));
  }

  deleteAttributeValue(request: ProductProto.DeleteAttributeValueRequest): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productGrpcService.deleteAttributeValue(request));
  }

  private mapAttributeValue({ metadataJson, ...value }: ProductProto.AttributeValue) {
    return {
      ...value,
      ...(metadataJson === undefined ? {} : { metadata: this.parseMetadata(metadataJson) }),
    };
  }

  private parseMetadata(metadataJson: string): unknown {
    try {
      return JSON.parse(metadataJson);
    } catch {
      return undefined;
    }
  }

  private handleAttributeValueError(error: unknown): never {
    const grpcError = error as { code?: number; details?: string; message?: string };
    if (grpcError?.code === status.ALREADY_EXISTS) {
      throw new ConflictException(grpcError.details ?? grpcError.message ?? 'Attribute value already exists');
    }
    throw error;
  }
}
