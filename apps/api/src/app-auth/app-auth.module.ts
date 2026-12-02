import { Module } from "@nestjs/common";
import { AppSignupService } from "../customers/app-signup.service";
import { AppAuthController } from "./app-auth.controller";
import { ActivationService } from "./activation.service";
import { AppAuthService } from "./app-auth.service";
import { PushController } from "./push.controller";

@Module({
  controllers: [AppAuthController, PushController],
  providers: [AppAuthService, ActivationService, AppSignupService],
  exports: [ActivationService],
})
export class AppAuthModule {}
