import { IsEmail, IsString, Length } from 'class-validator';

export class ConnectDto {
  @IsString()
  @Length(2, 64)
  appId!: string;

  @IsEmail()
  userEmail!: string;

  @IsString()
  @Length(2, 120)
  requestedBy!: string;
}
