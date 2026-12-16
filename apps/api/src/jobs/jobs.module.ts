import { Module } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { UrgencyQuotaService } from "../common/urgency-quota.service";
import { AppJobEditService } from "./app-job-edit.service";
import { AskFileService } from "./ask-file.service";
import { AppJobsController, AppJobsService } from "./app-jobs.controller";
import { CatalogController } from "./catalog.controller";
import { JobAdjustmentsService } from "./job-adjustments.service";
import { JobGroupService } from "./job-group.service";
import { JobSectorMoveService } from "./job-sector-move.service";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";
import { SectorAccess } from "./sector-access";
import { TimesController, TimesService } from "./times.controller";

@Module({
  controllers: [TimesController, JobsController, CatalogController, AppJobsController],
  providers: [JobsService, AskFileService, JobAdjustmentsService, JobGroupService, JobSectorMoveService, AppJobsService, AppJobEditService, TimesService, SectorAccess, AuditService, UrgencyQuotaService],
})
export class JobsModule {}
