import {
  BonusTransactionDirection,
  BonusTransactionType,
} from '@prisma/client';

export class TransactionDto {
  id: string;
  type: BonusTransactionType;
  direction: BonusTransactionDirection;
  amount: number;
  balance_after: number;
  purchase_amount: number | null;
  location_name: string | null;
  performed_by_name: string | null;
  comment: string | null;
  created_at: Date;
}

export class TransactionDetailDto extends TransactionDto {
  expires_at: Date | null;
}
