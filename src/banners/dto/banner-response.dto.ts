export class BannerResponseDto {
  id: string;
  title: string;
  image_url: string | null;
  link_url: string | null;
  is_published: boolean;
  sort_order: number;
  created_at: Date;
}
