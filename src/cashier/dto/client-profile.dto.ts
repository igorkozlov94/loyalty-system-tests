export class BurningSoonDto {
  amount: number;
  expires_at: string;
}

export class ClientListItemDto {
  id: string;
  name: string;
  phone: string | null;
  group_name: string | null;
  balance: number;
  burning_soon: BurningSoonDto | null;
  last_operation_at: Date | null;
  created_at: Date;
}

export class ClientProfileDto extends ClientListItemDto {
  email: string | null;
  cashback_pct: number;
  bonus_lifetime_days: number;
  redemption_limit_label: string;
}
