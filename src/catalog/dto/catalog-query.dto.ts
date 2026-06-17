import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { toBoolean } from '../../common/transformers/to-boolean.transform';

export class CatalogQueryDto {
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  hits_only?: boolean;
}
