export interface AdminConsultationPackage {
  id: string;
  title: string;
  price_inr: number;
  sort_order: number;
  duration: string;
  scope: string;
  summary: string;
  includes: string[];
  created_at: string;
  updated_at: string;
}
