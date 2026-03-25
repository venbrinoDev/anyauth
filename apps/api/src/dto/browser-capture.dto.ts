import { IsArray, IsOptional, IsString, Length } from 'class-validator';

export class BrowserCaptureDto {
  @IsString()
  @Length(6, 160)
  browserSessionId!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cookies?: string[];
}
