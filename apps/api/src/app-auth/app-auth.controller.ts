import { Controller, Get, HttpCode, Patch, Post, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { completeActivationSchema, customerLoginSchema, requestActivationSchema, senderIdentitySchema, setAppPasswordSchema, signupRequestSchema, type SenderIdentity, type SignupRequest } from "@viavinilo/contracts";
import type { z } from "zod";
import { CurrentCustomer, CustomerAuth, Public, type AuthCustomer } from "../auth/decorators";
import { ZodBody } from "../common/zod";
import { ActivationService } from "./activation.service";
import { AppAuthService } from "./app-auth.service";
import { AppSignupService } from "../customers/app-signup.service";

/**
 * Ingreso de los clientes a la app con email y contraseña (D-039). No hay autoalta (D-038): el cliente
 * pide el alta y un asesor la aprueba (D-137).
 */
@Controller("app")
export class AppAuthController {
  constructor(
    private readonly auth: AppAuthService,
    private readonly activation: ActivationService,
    private readonly signups: AppSignupService,
  ) {}

  /** Máximo 5 intentos por minuto desde la misma IP. */
  @Public()
  @Post("auth/login")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@ZodBody(customerLoginSchema) body: { user: string; password: string }) {
    return this.auth.login(body.user, body.password);
  }

  /** /activar: el cliente pide el link para crear su contraseña (D-049). Siempre responde lo mismo. */
  @Public()
  @Post("auth/activation/request")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestActivation(@ZodBody(requestActivationSchema) body: { email: string }) {
    return this.activation.request(body.email);
  }

  /** D-137: el cliente pide el alta con sus datos. Siempre responde lo mismo. */
  @Public()
  @Post("auth/signup")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  signup(@ZodBody(signupRequestSchema) body: SignupRequest) {
    return this.signups.request(body);
  }

  /** D-137: con la clave temporal del mail de aprobación, el cliente crea la suya. Solo sirve para eso. */
  @CustomerAuth()
  @Post("auth/password")
  @HttpCode(200)
  changePassword(@ZodBody(setAppPasswordSchema) body: z.output<typeof setAppPasswordSchema>, @CurrentCustomer() customer: AuthCustomer) {
    return this.auth.changePassword(customer.id, body.password);
  }

  /** El cliente crea su contraseña con el link y queda con la sesión iniciada. */
  @Public()
  @Post("auth/activation/complete")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async completeActivation(@ZodBody(completeActivationSchema) body: { token: string; password: string }) {
    const { customerId } = await this.activation.complete(body.token, body.password);
    return this.auth.sessionFor(customerId);
  }

  @CustomerAuth()
  @Get("me")
  me(@CurrentCustomer() customer: AuthCustomer) {
    return this.auth.me(customer.id);
  }

  /** D-167: nombre y empresa o marca, que pide el formulario de "Enviar trabajo" si faltan. */
  @CustomerAuth()
  @Patch("me/identity")
  updateIdentity(@CurrentCustomer() customer: AuthCustomer, @ZodBody(senderIdentitySchema) body: SenderIdentity) {
    return this.auth.updateIdentity(customer.id, body);
  }
}
