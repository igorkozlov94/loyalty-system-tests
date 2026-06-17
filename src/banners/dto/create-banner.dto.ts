import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { toBoolean } from '../../common/transformers/to-boolean.transform';

export class CreateBannerDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  link_url?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  is_published?: boolean;
}
