import initSqlJs, { Database, SqlValue } from 'sql.js';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import Jimp from 'jimp';
import { extractVisualSignature } from './services/visualSearch';
import { Product, ProductSize, StockMovement, User, UserRole } from './types';

export interface AppDatabase {
  db: Database;
  dbPath: string;
  uploadsDir: string;
  persist: () => void;
}

export async function createDatabase(
  dbPath = path.resolve(__dirname, '..', 'data', 'inventory.sqlite'),
  uploadsDir = path.resolve(__dirname, '..', 'uploads')
): Promise<AppDatabase> {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  const SQL = await initSqlJs();
  const db = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();

  const persist = () => {
    const data = db.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  };

  db.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'seller')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      barcode TEXT UNIQUE,
      image_url TEXT,
      visual_signature TEXT,
      description TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_sizes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      size TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      UNIQUE(product_id, size),
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      size TEXT NOT NULL,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  await seedInitialData(db, uploadsDir);
  persist();

  return { db, dbPath, uploadsDir, persist };
}

export function queryAll<T = Record<string, SqlValue>>(
  db: Database,
  sql: string,
  params: SqlValue[] = []
): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export function queryOne<T = Record<string, SqlValue>>(
  db: Database,
  sql: string,
  params: SqlValue[] = []
): T | null {
  const rows = queryAll<T>(db, sql, params);
  return rows[0] ?? null;
}

export function getLastInsertId(db: Database): number {
  const row = queryOne<{ id: number }>(db, 'SELECT last_insert_rowid() AS id');
  return Number(row?.id ?? 0);
}

export function hydrateProduct(db: Database, row: Record<string, SqlValue>): Product {
  const id = Number(row.id);
  const sizes = queryAll<ProductSize>(
    db,
    'SELECT id, product_id, size, stock FROM product_sizes WHERE product_id = ? ORDER BY CAST(size AS REAL), size',
    [id]
  );
  const total_stock = sizes.reduce((sum, s) => sum + Number(s.stock), 0);

  return {
    id,
    name: String(row.name),
    brand: String(row.brand),
    category: String(row.category),
    color: String(row.color ?? ''),
    price: Number(row.price),
    barcode: row.barcode ? String(row.barcode) : null,
    image_url: row.image_url ? String(row.image_url) : null,
    description: row.description ? String(row.description) : null,
    active: Number(row.active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    sizes,
    total_stock,
  };
}

export function listRecentMovements(db: Database, limit = 30): StockMovement[] {
  return queryAll<StockMovement>(
    db,
    `SELECT sm.id, sm.product_id, p.name AS product_name, sm.size, sm.delta, sm.reason,
            sm.user_id, u.name AS user_name, sm.created_at
     FROM stock_movements sm
     LEFT JOIN products p ON p.id = sm.product_id
     LEFT JOIN users u ON u.id = sm.user_id
     ORDER BY sm.id DESC
     LIMIT ?`,
    [limit]
  );
}

async function createSampleShoeImage(
  uploadsDir: string,
  filename: string,
  primaryHex: number,
  soleHex: number,
  accentHex: number,
  style: 'sneaker' | 'sandal' | 'boot'
): Promise<{ imageUrl: string; signature: number[] }> {
  const filePath = path.join(uploadsDir, filename);
  let buffer: Buffer;

  if (fs.existsSync(filePath)) {
    buffer = fs.readFileSync(filePath);
  } else {
    const img = new Jimp(160, 160, 0xf4f5f7ff);

    // Draw simple distinct shoe silhouette so visual search has real features on first run
    const fillRect = (x0: number, y0: number, w: number, h: number, color: number) => {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          if (x >= 0 && x < 160 && y >= 0 && y < 160) {
            img.setPixelColor(color, x, y);
          }
        }
      }
    };

    if (style === 'sneaker') {
      fillRect(25, 102, 110, 18, soleHex);
      fillRect(28, 68, 95, 36, primaryHex);
      fillRect(50, 52, 46, 20, primaryHex);
      fillRect(72, 76, 36, 10, accentHex);
    } else if (style === 'sandal') {
      fillRect(22, 106, 116, 14, soleHex);
      fillRect(42, 78, 22, 28, primaryHex);
      fillRect(88, 76, 28, 30, primaryHex);
      fillRect(58, 74, 38, 10, accentHex);
    } else {
      fillRect(26, 104, 108, 18, soleHex);
      fillRect(30, 38, 56, 68, primaryHex);
      fillRect(70, 74, 60, 32, primaryHex);
      fillRect(34, 52, 16, 24, accentHex);
    }

    buffer = await img.getBufferAsync(Jimp.MIME_PNG);
    fs.writeFileSync(filePath, buffer);
  }

  const signature = await extractVisualSignature(buffer);
  return { imageUrl: `/uploads/${filename}`, signature };
}

async function seedInitialData(db: Database, uploadsDir: string) {
  const userCount = queryOne<{ count: number }>(db, 'SELECT COUNT(*) AS count FROM users');
  if (Number(userCount?.count ?? 0) === 0) {
    const adminHash = bcrypt.hashSync('admin123', 10);
    const sellerHash = bcrypt.hashSync('venta123', 10);

    db.run(
      'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      ['Dueño Administrador', 'admin', adminHash, 'admin' satisfies UserRole]
    );
    db.run(
      'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      ['Vendedor Tienda', 'vendedor', sellerHash, 'seller' satisfies UserRole]
    );
  }

  const prodCount = queryOne<{ count: number }>(db, 'SELECT COUNT(*) AS count FROM products');
  if (Number(prodCount?.count ?? 0) === 0) {
    const samples: Array<{
      name: string;
      brand: string;
      category: string;
      color: string;
      price: number;
      barcode: string | null;
      description: string;
      file: string;
      primary: number;
      sole: number;
      accent: number;
      style: 'sneaker' | 'sandal' | 'boot';
      sizes: Array<[string, number]>;
    }> = [
      {
        name: 'Zapatilla Urbana Runner Roja',
        brand: 'Nike',
        category: 'Zapatillas',
        color: 'Rojo / Blanco',
        price: 249.9,
        barcode: '7501001001011',
        description: 'Zapatilla ligera con suela amortiguada ideal para uso diario.',
        file: 'seed-sneaker-red.png',
        primary: 0xdc2626ff,
        sole: 0xffffffff,
        accent: 0x111827ff,
        style: 'sneaker',
        sizes: [['38', 3], ['39', 5], ['40', 4], ['41', 2], ['42', 0]],
      },
      {
        name: 'Zapatilla Classic Court Azul',
        brand: 'Adidas',
        category: 'Zapatillas',
        color: 'Azul Marino',
        price: 219.0,
        barcode: '7501001001028',
        description: 'Modelo clásico de lona y goma resistente.',
        file: 'seed-sneaker-blue.png',
        primary: 0x1d4ed8ff,
        sole: 0xfef3c7ff,
        accent: 0xffffffff,
        style: 'sneaker',
        sizes: [['37', 2], ['38', 4], ['39', 6], ['40', 3]],
      },
      {
        name: 'Sandalia Verano Tiras Doradas',
        brand: 'Ipanema',
        category: 'Sandalias',
        color: 'Beige / Dorado',
        price: 79.5,
        barcode: null, // Sin codigo de barras: ideal para probar reconocimiento visual
        description: 'Sandalia fresca sin caja ni etiqueta de código de barras.',
        file: 'seed-sandal-beige.png',
        primary: 0xd97706ff,
        sole: 0x78350fff,
        accent: 0xfde047ff,
        style: 'sandal',
        sizes: [['35', 4], ['36', 7], ['37', 5], ['38', 3], ['39', 1]],
      },
      {
        name: 'Sandalia Playa Sport Negra',
        brand: 'Rider',
        category: 'Sandalias',
        color: 'Negro / Turquesa',
        price: 65.0,
        barcode: null, // Sin codigo de barras
        description: 'Sandalia anatómica antideslizante resistente al agua.',
        file: 'seed-sandal-black.png',
        primary: 0x1f2937ff,
        sole: 0x111827ff,
        accent: 0x06b6d4ff,
        style: 'sandal',
        sizes: [['38', 5], ['39', 4], ['40', 6], ['41', 4], ['42', 2]],
      },
      {
        name: 'Botín Cuero Chelsea Café',
        brand: 'Caterpillar',
        category: 'Botas',
        color: 'Café',
        price: 329.0,
        barcode: '7501001001059',
        description: 'Botín de cuero genuino con suela tractorada.',
        file: 'seed-boot-brown.png',
        primary: 0x7c2d12ff,
        sole: 0x1c1917ff,
        accent: 0xf59e0bff,
        style: 'boot',
        sizes: [['39', 2], ['40', 3], ['41', 3], ['42', 1]],
      },
      {
        name: 'Sandalia Plataforma Rosa Pastel',
        brand: 'Moleca',
        category: 'Sandalias',
        color: 'Rosa',
        price: 115.0,
        barcode: '7501001001066',
        description: 'Sandalia cómoda con plataforma liviana.',
        file: 'seed-sandal-pink.png',
        primary: 0xec4899ff,
        sole: 0xfafaf9ff,
        accent: 0xfbcfe8ff,
        style: 'sandal',
        sizes: [['35', 2], ['36', 4], ['37', 5], ['38', 2]],
      },
    ];

    for (const s of samples) {
      const { imageUrl, signature } = await createSampleShoeImage(
        uploadsDir,
        s.file,
        s.primary,
        s.sole,
        s.accent,
        s.style
      );
      db.run(
        `INSERT INTO products (name, brand, category, color, price, barcode, image_url, visual_signature, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.name,
          s.brand,
          s.category,
          s.color,
          s.price,
          s.barcode,
          imageUrl,
          JSON.stringify(signature),
          s.description,
        ]
      );
      const productId = getLastInsertId(db);
      for (const [size, stock] of s.sizes) {
        db.run(
          'INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)',
          [productId, size, stock]
        );
      }
    }
  }
}

export function serializeUser(row: Record<string, SqlValue>): User {
  return {
    id: Number(row.id),
    name: String(row.name),
    username: String(row.username),
    role: String(row.role) as UserRole,
    active: Number(row.active),
    created_at: String(row.created_at),
  };
}
