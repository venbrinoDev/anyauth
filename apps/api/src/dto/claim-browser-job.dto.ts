import { IsOptional, IsString, Length } from 'class-validator';

export class ClaimBrowserJobDto {
  @IsString()
  @Length(3, 120)
  workerId!: string;

  @IsOptional()
  @IsString()
  @Length(0, 240)
  note?: string;
}
