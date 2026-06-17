export class SellerListItemDto {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  location_name: string | null;
  ops_last_30d: number;
  last_active_at: Date | null;
  is_active: boolean;
}
