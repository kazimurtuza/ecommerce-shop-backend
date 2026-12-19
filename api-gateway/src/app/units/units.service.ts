import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { ProductProto } from '@org/shared';
import type { CreateUnitDto } from './dto/create-unit.dto';
import type { UpdateUnitDto } from './dto/update-unit.dto';

@Injectable()
export class UnitsService implements OnModuleInit {
  private productGrpcService!: ProductProto.ProductServiceClient;

  constructor(@Inject('PRODUCT_SERVICE') private readonly client: ClientGrpc) {}

  onModuleInit() {
    this.productGrpcService = this.client.getService<ProductProto.ProductServiceClient>('ProductService');
  }

  create(dto: CreateUnitDto): Promise<ProductProto.UnitResponse> {
    return firstValueFrom(this.productGrpcService.createUnit({
      name: dto.name.trim(),
      symbol: dto.symbol.trim(),
      isActive: dto.is_active,
    }));
  }

  getAll(isActive?: boolean): Promise<ProductProto.UnitListResponse> {
    return firstValueFrom(this.productGrpcService.getAllUnits({ isActive }));
  }

  getById(id: string): Promise<ProductProto.UnitResponse> {
    return firstValueFrom(this.productGrpcService.getUnitById({ id }));
  }

  update(id: string, dto: UpdateUnitDto): Promise<ProductProto.UnitResponse> {
    return firstValueFrom(this.productGrpcService.updateUnit({
      id,
      name: dto.name?.trim(),
      symbol: dto.symbol?.trim(),
      isActive: dto.is_active,
    }));
  }

  remove(id: string): Promise<ProductProto.DeleteResponse> {
    return firstValueFrom(this.productGrpcService.deleteUnit({ id }));
  }
}
