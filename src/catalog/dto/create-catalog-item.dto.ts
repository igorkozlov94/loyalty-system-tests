import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { toBoolean } from '../../common/transformers/to-boolean.transform';

export class CreateCatalogItemDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  price_label: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  is_hit?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  is_published?: boolean;
}
