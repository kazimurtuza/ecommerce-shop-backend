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
  /** ID returned by POST /products/images/upload. */
  productImageId?: string;
  originalFilename?: string;
  imageUrl?: string;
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
  unitId?: string;
  tags?: string[];
  status?: ProductStatusInput;
  variants: CreateProductVariantDto[];
  imageGroups?: CreateProductImageGroupDto[];
}
