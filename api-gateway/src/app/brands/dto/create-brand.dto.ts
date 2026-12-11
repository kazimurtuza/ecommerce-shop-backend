export type CreateBrandDto = {
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  status: 0 | 1;
};
