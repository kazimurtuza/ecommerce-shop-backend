import { Controller } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { ProductProto } from '@org/shared';
import { UnitsService } from './units.service';

@Controller()
export class UnitsController {
  constructor(private readonly unitsService: UnitsService) {}

  @GrpcMethod('ProductService', 'CreateUnit')
  async create(request: ProductProto.CreateUnitRequest): Promise<ProductProto.UnitResponse> {
    return this.respond('Unit created successfully', await this.unitsService.create(request));
  }

  @GrpcMethod('ProductService', 'GetUnitById')
  async getById(request: ProductProto.GetUnitByIdRequest): Promise<ProductProto.UnitResponse> {
    return this.respond('Unit retrieved successfully', await this.unitsService.getById(request.id));
  }

  @GrpcMethod('ProductService', 'GetAllUnits')
  async getAll(request: ProductProto.GetAllUnitsRequest): Promise<ProductProto.UnitListResponse> {
    try {
      const units = await this.unitsService.getAll(request);
      return { success: true, units: units.map((unit) => this.toProto(unit)) };
    } catch (error) {
      this.rethrow(error, 'Could not get units');
    }
  }

  @GrpcMethod('ProductService', 'UpdateUnit')
  async update(request: ProductProto.UpdateUnitRequest): Promise<ProductProto.UnitResponse> {
    return this.respond('Unit updated successfully', await this.unitsService.update(request));
  }

  @GrpcMethod('ProductService', 'DeleteUnit')
  async remove(request: ProductProto.DeleteUnitRequest): Promise<ProductProto.DeleteResponse> {
    try {
      await this.unitsService.softDelete(request.id);
      return { success: true, message: 'Unit deleted successfully' };
    } catch (error) {
      this.rethrow(error, 'Could not delete unit');
    }
  }

  private respond(message: string, unit: { id: string; name: string; symbol: string; is_active: boolean; created_at: Date; updated_at: Date }): ProductProto.UnitResponse {
    return { success: true, message, unit: this.toProto(unit) };
  }

  private toProto(unit: { id: string; name: string; symbol: string; is_active: boolean; created_at: Date; updated_at: Date }): ProductProto.Unit {
    return {
      id: unit.id,
      name: unit.name,
      symbol: unit.symbol,
      isActive: unit.is_active,
      createdAt: unit.created_at.toISOString(),
      updatedAt: unit.updated_at.toISOString(),
    };
  }

  private rethrow(error: unknown, fallbackMessage: string): never {
    if (error instanceof RpcException) throw error;
    throw new RpcException({ code: status.INTERNAL, message: fallbackMessage });
  }
}
