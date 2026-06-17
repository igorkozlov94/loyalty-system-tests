import { IsOptional, IsString } from 'class-validator';

export class UpdateSiteContentDto {
  @IsOptional()
  @IsString()
  hero_title?: string;

  @IsOptional()
  @IsString()
  hero_subtitle?: string;

  @IsOptional()
  @IsString()
  about_text?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  whatsapp_phone?: string;
}
