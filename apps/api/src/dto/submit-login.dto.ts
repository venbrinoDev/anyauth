import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class SubmitLoginDto {
  @IsString()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  @IsString()
  @IsOptional()
  otp?: string;
}
