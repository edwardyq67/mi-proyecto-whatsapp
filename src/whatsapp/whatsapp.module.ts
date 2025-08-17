import { Module } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { WhatsappController } from './whatsapp.controller';
import { ProductsModule } from 'src/products/products.module';
import { CategoriesModule } from 'src/categories/categories.module';

@Module({
  imports: [ProductsModule, CategoriesModule], // Volvemos a importar los módulos de productos y categorías.
  providers: [WhatsappService],
  controllers: [WhatsappController],
})
export class WhatsappModule {}


