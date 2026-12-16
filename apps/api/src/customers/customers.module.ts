import { Module } from "@nestjs/common";
import { AppAuthModule } from "../app-auth/app-auth.module";
import { AuditService } from "../audit/audit.service";
import { CustomerMatchService } from "./customer-match.service";
import { CustomerMergeService } from "./customer-merge.service";
import { CustomersController } from "./customers.controller";
import { CustomersService } from "./customers.service";

@Module({
  imports: [AppAuthModule],
  controllers: [CustomersController],
  providers: [CustomersService, CustomerMatchService, CustomerMergeService, AuditService],
  exports: [CustomersService],
})
export class CustomersModule {}
