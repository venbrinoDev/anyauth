import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class BrowserJobArtifactDto {
  @IsIn(['screenshot', 'html-snapshot', 'log'])
  type!: 'screenshot' | 'html-snapshot' | 'log';

  @IsOptional()
  @IsString()
  @Length(0, 500)
  path?: string;

  @IsString()
  @Length(1, 160)
  label!: string;

  @IsString()
  createdAt!: string;
}

export class UpdateBrowserJobDto {
  @IsString()
  @Length(3, 120)
  workerId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^(in-progress|failed|captured)$/)
  status?: 'in-progress' | 'failed' | 'captured';

  @IsOptional()
  @IsString()
  @Length(0, 240)
  note?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  error?: string;

  @IsOptional()
  @IsIn(['otp', 'captcha', 'manual-review'])
  challengeType?: 'otp' | 'captcha' | 'manual-review';

  @IsOptional()
  @IsString()
  challengeDetectedAt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BrowserJobArtifactDto)
  artifacts?: BrowserJobArtifactDto[];
}
