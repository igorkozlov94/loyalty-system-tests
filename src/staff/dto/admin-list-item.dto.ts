export class AdminListItemDto {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  last_active_at: Date | null;
  is_active: boolean;
  is_current: boolean;
}
