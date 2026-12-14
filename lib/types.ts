export type Product = {
  id: string;
  sku: string;
  name: string;
  category: string;
  purity: string;
  tracking_mode: "pieces" | "weight" | "both";
  quantity: number;
  net_weight_g: number;
  min_quantity: number;
  min_weight_g: number;
  purchase_rate: number;
  created_at?: string;
};
