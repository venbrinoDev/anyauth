import {
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
} from 'class-validator';

export class ProxyRequestDto {
  @IsString()
  @Matches(/^(GET|POST|PUT|PATCH|DELETE)$/i, {
    message: 'method must be GET, POST, PUT, PATCH, or DELETE',
  })
  method!: string;

  @IsUrl({ require_tld: false }, { message: 'url must be a valid URL' })
  url!: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  body?: unknown;
}
