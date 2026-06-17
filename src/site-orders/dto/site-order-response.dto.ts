export class SiteOrderResponseDto {
  id: string;
  client_name: string;
  phone: string;
  product_description: string;
  desired_date: Date | null;
  comment: string | null;
  status: string;
  assigned_to_name: string | null;
  created_at: Date;
  updated_at: Date;
}
