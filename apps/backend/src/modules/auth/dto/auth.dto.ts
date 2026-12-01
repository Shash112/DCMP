import { IsEmail, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  tenantSlug?: string;

  /** Optional client org hint — never used as authorization */
  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(1)
  refreshToken!: string;
}

export class LogoutDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class RevokeSessionDto {
  @IsUUID()
  sessionId!: string;

  @IsUUID()
  organizationId!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email!: string;

  /**
   * Optional organization lookup hint for org-scoped identity.
   * Never treated as authorization for unauthenticated callers.
   */
  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(16)
  token!: string;

  /** OpenAPI ResetPasswordRequest minLength: 12 */
  @IsString()
  @MinLength(12)
  newPassword!: string;
}
