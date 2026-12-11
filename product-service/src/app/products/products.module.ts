import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ProductVariantsModule } from './variants/product-variants.module';
import { CloudinaryService } from './cloudinary.service';

@Module({
  imports: [PrismaModule, ProductVariantsModule],
  controllers: [ProductsController],
  providers: [ProductsService, CloudinaryService],
})
export class ProductsModule {}
