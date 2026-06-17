import { TransactionDto } from './transaction.dto';

export class EarnResultDto {
  transaction: TransactionDto;
  bonuses_earned: number;
  new_balance: number;
}
