import { Module } from '@nestjs/common';
import { CategoriesModule } from './categories/categories.module';
import { PrismaModule } from './prisma/prisma.module';
import { AttributesModule } from './attributes/attributes.module';
import { AttributeValuesModule } from './attribute-values/attribute-values.module';
import { BrandsModule } from './brands/brands.module';
import { ProductsModule } from './products/products.module';
import { HomeSectionsModule } from './home-sections/home-sections.module';
import { TagsModule } from './tags/tags.module';
import { UnitsModule } from './units/units.module';

@Module({
  imports: [
    PrismaModule,
    CategoriesModule,
    AttributesModule,
    AttributeValuesModule,
    BrandsModule,
    ProductsModule,
    HomeSectionsModule,
    TagsModule,
    UnitsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
