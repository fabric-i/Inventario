export type UserRole = 'admin' | 'seller';

export interface User {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  active: number;
  created_at: string;
}

export interface ProductSize {
  id: number;
  product_id: number;
  size: string;
  stock: number;
}

export interface Product {
  id: number;
  name: string;
  brand: string;
  category: string;
  color: string;
  price: number;
  barcode: string | null;
  image_url: string | null;
  description: string | null;
  active: number;
  created_at: string;
  updated_at: string;
  sizes: ProductSize[];
  total_stock: number;
}

export interface VisualMatch {
  product: Product;
  similarity: number;
  source: 'local' | 'gemini';
}

export interface StockMovement {
  id: number;
  product_id: number;
  product_name?: string;
  size: string;
  delta: number;
  reason: string;
  user_id: number | null;
  user_name?: string | null;
  created_at: string;
}

export interface ProductPayload {
  name: string;
  brand: string;
  category: string;
  color: string;
  price: number;
  barcode: string | null;
  description: string | null;
  imageBase64?: string;
  sizes: Array<{ size: string; stock: number }>;
}
