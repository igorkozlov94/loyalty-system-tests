export class LoyaltyGroupResponseDto {
  id: string;
  name: string;
  cashback_pct: number;
  bonus_lifetime_days: number;
  redemption_limit: string;
  redemption_value: number | null;
  description_for_client: string | null;
  sort_order: number;
  clients_count: number;
}
