export class CatalogItemResponseDto {
  id: string;
  name: string;
  price_label: string;
  description: string | null;
  image_url: string | null;
  is_hit: boolean;
  is_published: boolean;
  sort_order: number;
}
