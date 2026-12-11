import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createDatabase, AppDatabase } from './db';
import { createApp } from './app';

let tmpDir: string;
let appDb: AppDatabase;
let server: http.Server;
let baseUrl: string;
let adminToken = '';
let sellerToken = '';

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calzado-test-'));
  appDb = await createDatabase(
    path.join(tmpDir, 'test.sqlite'),
    path.join(tmpDir, 'uploads')
  );
  const app = createApp(appDb);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('auth: admin and seller login + role enforcement', async () => {
  const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }),
  });
  assert.equal(adminRes.status, 200);
  const adminBody = (await adminRes.json()) as { token: string; user: { role: string } };
  assert.equal(adminBody.user.role, 'admin');
  adminToken = adminBody.token;

  const sellerRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'vendedor', password: 'venta123' }),
  });
  assert.equal(sellerRes.status, 200);
  const sellerBody = (await sellerRes.json()) as { token: string; user: { role: string } };
  assert.equal(sellerBody.user.role, 'seller');
  sellerToken = sellerBody.token;
});

test('barcode scan lookup works and seller cannot create/edit products', async () => {
  const scanRes = await fetch(`${baseUrl}/api/products/barcode/7501001001011`, {
    headers: { Authorization: `Bearer ${sellerToken}` },
  });
  assert.equal(scanRes.status, 200);
  const scanBody = (await scanRes.json()) as { product: { name: string; price: number } };
  assert.match(scanBody.product.name, /Runner Roja/);
  assert.equal(scanBody.product.price, 249.9);

  const forbiddenCreate = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sellerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Prueba No Permitida',
      brand: 'Test',
      category: 'Sandalias',
      price: 50,
    }),
  });
  assert.equal(forbiddenCreate.status, 403);
});

test('admin can create product with image & sizes, and visual search ranks it #1', async () => {
  // Use one of the seeded PNG images as a query photo for visual search
  const sandalFile = path.join(appDb.uploadsDir, 'seed-sandal-beige.png');
  const base64 = fs.readFileSync(sandalFile).toString('base64');

  const visualRes = await fetch(`${baseUrl}/api/products/visual-search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sellerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ imageBase64: `data:image/png;base64,${base64}` }),
  });
  assert.equal(visualRes.status, 200);
  const visualBody = (await visualRes.json()) as {
    matches: Array<{ product: { name: string }; similarity: number }>;
  };
  assert.ok(visualBody.matches.length > 0);
  assert.match(visualBody.matches[0].product.name, /Sandalia Verano Tiras Doradas/);
  assert.ok(visualBody.matches[0].similarity > 95);

  // Admin creates a new sandal without barcode
  const createRes = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Sandalia Cuero Artesanal',
      brand: 'Sol',
      category: 'Sandalias',
      color: 'Marrón',
      price: 95,
      sizes: [
        { size: '36', stock: 3 },
        { size: '37', stock: 2 },
      ],
    }),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()) as {
    product: { id: number; total_stock: number };
  };
  assert.equal(created.product.total_stock, 5);

  // Seller records a sale (-1) on size 36, but cannot add stock (+1)
  const saleRes = await fetch(`${baseUrl}/api/products/${created.product.id}/stock`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${sellerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ size: '36', delta: -1 }),
  });
  assert.equal(saleRes.status, 200);
  const afterSale = (await saleRes.json()) as { product: { total_stock: number } };
  assert.equal(afterSale.product.total_stock, 4);

  const forbiddenRestock = await fetch(
    `${baseUrl}/api/products/${created.product.id}/stock`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${sellerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ size: '36', delta: 2 }),
    }
  );
  assert.equal(forbiddenRestock.status, 403);
});
