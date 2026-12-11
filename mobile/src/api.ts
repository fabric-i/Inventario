import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Product,
  ProductPayload,
  StockMovement,
  User,
  UserRole,
  VisualMatch,
} from './types';

const TOKEN_KEY = 'calzado_auth_token';
const API_URL_KEY = 'calzado_api_url';

export function getDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:4000';
}

let currentBaseUrl = getDefaultApiUrl();
let currentToken: string | null = null;

export async function loadSavedSessionConfig(): Promise<{
  baseUrl: string;
  token: string | null;
}> {
  const [savedUrl, savedToken] = await Promise.all([
    AsyncStorage.getItem(API_URL_KEY),
    AsyncStorage.getItem(TOKEN_KEY),
  ]);
  if (savedUrl) currentBaseUrl = savedUrl;
  currentToken = savedToken;
  return { baseUrl: currentBaseUrl, token: currentToken };
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, '');
  currentBaseUrl = cleaned || getDefaultApiUrl();
  await AsyncStorage.setItem(API_URL_KEY, currentBaseUrl);
  return currentBaseUrl;
}

export function getApiBaseUrl(): string {
  return currentBaseUrl;
}

export function resolveImageUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  return `${currentBaseUrl}${imageUrl}`;
}

export async function saveToken(token: string | null): Promise<void> {
  currentToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (currentToken) {
    headers.Authorization = `Bearer ${currentToken}`;
  }

  const res = await fetch(`${currentBaseUrl}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getProducts: (params?: { search?: string; category?: string; size?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'Todas') {
      qs.set('category', params.category);
    }
    if (params?.size && params.size !== 'Todas') qs.set('size', params.size);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ products: Product[] }>(`/api/products${suffix}`);
  },

  getByBarcode: (code: string) =>
    request<{ product: Product }>(
      `/api/products/barcode/${encodeURIComponent(code.trim())}`
    ),

  visualSearch: (imageBase64: string) =>
    request<{ matches: VisualMatch[] }>('/api/products/visual-search', {
      method: 'POST',
      body: JSON.stringify({ imageBase64 }),
    }),

  createProduct: (payload: ProductPayload) =>
    request<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProduct: (id: number, payload: Partial<ProductPayload>) =>
    request<{ product: Product }>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adjustStock: (id: number, size: string, delta: number, reason?: string) =>
    request<{ product: Product }>(`/api/products/${id}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ size, delta, reason }),
    }),

  deleteProduct: (id: number) =>
    request<{ ok: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),

  getUsers: () => request<{ users: User[] }>('/api/users'),

  createUser: (payload: {
    name: string;
    username: string;
    password: string;
    role: UserRole;
  }) =>
    request<{ user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleUserActive: (id: number, active: boolean) =>
    request<{ user: User }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  getMovements: () => request<{ movements: StockMovement[] }>('/api/movements'),
};
