import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { getProductProtoPath, PRODUCT_PACKAGE } from '@org/shared';
import { HomeSectionsController } from './home-sections.controller';
import { HomeSectionsService } from './home-sections.service';

@Module({
  imports: [ClientsModule.register([{
    name: 'PRODUCT_SERVICE',
    transport: Transport.GRPC,
    options: { package: PRODUCT_PACKAGE, protoPath: getProductProtoPath(), url: process.env.PRODUCT_GRPC_URL || 'localhost:4002' },
  }])],
  controllers: [HomeSectionsController],
  providers: [HomeSectionsService],
})
export class HomeSectionsModule {}
