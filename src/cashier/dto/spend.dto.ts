import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsPositive, IsUUID, Min } from 'class-validator';

export class SpendDto {
  @IsUUID()
  client_id: string;

  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  purchase_amount: number;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  amount_to_spend: number;
}
