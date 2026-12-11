export type ProductStatusInput = 'draft' | 'active' | 'inactive';

export interface CreateProductVariantDto {
  sku?: string;
  barcode?: string;
  price?: string;
  salePrice?: string;
  costPrice?: string;
  imgLink?: string;
  discountAmount?: string;
  isDefault?: boolean;
  imageGroupKey?: string;
  attributes?: Array<{
    attributeId?: string;
    attributeValueId?: string;
  }>;
}

export interface CreateProductImageDto {
  /** Multipart file field name. The corresponding file is uploaded during product creation. */
  uploadKey?: string;
  /** Kept for existing clients that already uploaded an image. */
  storagePath?: string;
  originalFilename?: string;
  isPrimary?: boolean;
  sortOrder?: number;
  processingStatus?: string;
}

export interface CreateProductImageGroupDto {
  name?: string;
  groupKey?: string;
  isDefault?: boolean;
  images?: CreateProductImageDto[];
}

export interface CreateProductDto {
  name?: string;
  slug?: string;
  description?: string;
  categoryId?: string;
  brandId?: string;
  status?: ProductStatusInput;
  variants: CreateProductVariantDto[];
  imageGroups?: CreateProductImageGroupDto[];
}
