import { IsString, Length } from 'class-validator';

export class ApproveRiskDto {
  @IsString()
  @Length(3, 180)
  action!: string;

  @IsString()
  @Length(3, 240)
  reason!: string;
}
