import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { AttributesModule } from './attributes/attributes.module';
import { ProductsModule } from './products/products.module';
import { HomeSectionsModule } from './home-sections/home-sections.module';
import { BrandsModule } from './brands/brands.module';
import { TagsModule } from './tags/tags.module';
import { UnitsModule } from './units/units.module';

@Module({
  imports: [AuthModule, CategoriesModule, AttributesModule, ProductsModule, HomeSectionsModule, BrandsModule, TagsModule, UnitsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
