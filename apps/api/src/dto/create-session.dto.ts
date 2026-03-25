import {
  IsString,
  IsNotEmpty,
  IsBoolean,
  IsOptional,
  IsUrl,
  ValidateIf,
} from 'class-validator';

export class CreateSessionDto {
  @ValidateIf((dto: CreateSessionDto) => !dto.targetUrl)
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  appId?: string;

  @ValidateIf((dto: CreateSessionDto) => !dto.appId)
  @IsUrl({ require_tld: false }, { message: 'targetUrl must be a valid URL' })
  @IsOptional()
  targetUrl?: string;

  @IsString()
  @IsNotEmpty()
  requestedBy!: string;

  @IsString()
  @IsNotEmpty()
  requesterHandle!: string;

  @IsBoolean()
  @IsOptional()
  requiresOtp?: boolean;
}
