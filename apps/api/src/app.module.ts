import { Module } from '@nestjs/common';
import { BrokerController } from './broker.controller';
import { BrokerService } from './broker.service';
import { AuthGuard } from './auth.guard';

@Module({
  imports: [],
  controllers: [BrokerController],
  providers: [BrokerService, AuthGuard],
})
export class AppModule {}
