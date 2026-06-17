import { TransactionDto } from './transaction.dto';

export class SpendResultDto {
  transaction: TransactionDto;
  bonuses_spent: number;
  new_balance: number;
  discount_to_apply: number;
}
