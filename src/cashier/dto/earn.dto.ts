import { Type } from 'class-transformer';
import { IsNumber, IsPositive, IsUUID } from 'class-validator';

export class EarnDto {
  @IsUUID()
  client_id: string;

  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  purchase_amount: number;
}
