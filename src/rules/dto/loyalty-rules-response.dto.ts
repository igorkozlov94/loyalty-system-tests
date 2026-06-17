export class LoyaltyRulesResponseDto {
  cashback_pct: number;
  bonus_lifetime_days: number;
  redemption_limit: string;
  redemption_value: number | null;
  burn_notify_days: number;
  description_for_client: string | null;
  updated_at: Date;
  updated_by_name: string | null;
}
