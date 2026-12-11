import { BadRequestException, Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import type { ProductProto } from '@org/shared';
import { AttributesService } from './attributes.service';

@Controller('attribute-values')
export class AttributeValuesController {
  constructor(private readonly attributesService: AttributesService) {}

  @Post()
  create(
    @Body() body: { attributeId?: string; value?: string; metadata?: unknown },
  ) {
    const attributeId = body?.attributeId?.trim();
    const value = body?.value?.trim();
    if (!attributeId || !value) {
      throw new BadRequestException('attributeId and value are required');
    }

    return this.attributesService.createAttributeValue({
      attributeId,
      value,
      metadataJson: this.serializeMetadata(body.metadata),
    });
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() body: { value?: string; metadata?: unknown },
  ) {
    const value = body?.value?.trim();
    if (body?.value !== undefined && !value) {
      throw new BadRequestException('value must not be empty');
    }
    const metadataJson = this.serializeMetadata(body?.metadata);
    if (value === undefined && metadataJson === undefined) {
      throw new BadRequestException('value or metadata is required');
    }

    return this.attributesService.updateAttributeValue({ id, value, metadataJson });
  }

  @Delete(':id')
  delete(@Param('id') id: string): Promise<ProductProto.DeleteResponse> {
    return this.attributesService.deleteAttributeValue({ id });
  }

  private serializeMetadata(metadata: unknown): string | undefined {
    if (metadata === undefined) return undefined;
    if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new BadRequestException('metadata must be a JSON object');
    }
    return JSON.stringify(metadata);
  }
}
