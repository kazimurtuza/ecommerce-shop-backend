export interface HomeSectionItemDto {
  productId: string;
  sortOrder?: number;
}

export interface CreateHomeSectionDto {
  title: string;
  layoutType: string;
  sourceType: string;
  sourceId?: string;
  itemLimit?: number;
  sortOrder?: number;
  isActive?: boolean;
  items?: HomeSectionItemDto[];
}

export type UpdateHomeSectionDto = Partial<CreateHomeSectionDto>;
