import { Router, Response } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import {
  AppDatabase,
  getLastInsertId,
  hydrateProduct,
  listRecentMovements,
  queryAll,
  queryOne,
} from '../db';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth';
import {
  extractVisualSignature,
  ProductWithSignature,
  rankVisualMatches,
} from '../services/visualSearch';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

interface SizeInput {
  size: string;
  stock: number;
}

function parseSizes(raw: unknown): SizeInput[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const dedup = new Map<string, number>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const size = String(rec.size ?? '').trim();
    const stock = Math.max(0, Math.floor(Number(rec.stock ?? 0)));
    if (size) {
      dedup.set(size, Number.isFinite(stock) ? stock : 0);
    }
  }
  return Array.from(dedup.entries()).map(([size, stock]) => ({ size, stock }));
}

function decodeBase64Image(input: string): { buffer: Buffer; ext: string } | null {
  const match = input.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (match) {
    const ext = match[1].toLowerCase() === 'png' ? '.png' : '.jpg';
    return { buffer: Buffer.from(match[2], 'base64'), ext };
  }
  if (/^[A-Za-z0-9+/=]+$/.test(input.slice(0, 100))) {
    return { buffer: Buffer.from(input, 'base64'), ext: '.jpg' };
  }
  return null;
}

function saveImageBuffer(
  uploadsDir: string,
  buffer: Buffer,
  originalName = 'shoe.jpg'
): string {
  const rawExt = path.extname(originalName).toLowerCase();
  const ext = ['.png', '.jpg', '.jpeg', '.webp'].includes(rawExt) ? rawExt : '.jpg';
  const filename = `shoe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);
  return `/uploads/${filename}`;
}

export function createProductsRouter(appDb: AppDatabase): Router {
  const router = Router();
  const { db, uploadsDir, persist } = appDb;

  router.get('/products', requireAuth, (req, res: Response) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const category = String(req.query.category ?? '').trim();
    const sizeFilter = String(req.query.size ?? '').trim();
    const hasBarcode = req.query.hasBarcode;

    const rows = queryAll(
      db,
      'SELECT * FROM products WHERE active = 1 ORDER BY updated_at DESC, id DESC'
    );

    let products = rows.map((row) => hydrateProduct(db, row));

    if (search) {
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.brand.toLowerCase().includes(search) ||
          p.color.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search) ||
          (p.barcode && p.barcode.toLowerCase().includes(search))
      );
    }

    if (category && category !== 'Todas') {
      products = products.filter((p) => p.category === category);
    }

    if (sizeFilter) {
      products = products.filter((p) =>
        p.sizes.some((s) => s.size === sizeFilter && s.stock > 0)
      );
    }

    if (hasBarcode === 'true') {
      products = products.filter((p) => Boolean(p.barcode));
    } else if (hasBarcode === 'false') {
      products = products.filter((p) => !p.barcode);
    }

    res.json({ products });
  });

  router.get('/products/barcode/:code', requireAuth, (req, res: Response) => {
    const code = String(req.params.code ?? '').trim();
    if (!code) {
      res.status(400).json({ error: 'Código de barras inválido.' });
      return;
    }

    const row = queryOne(
      db,
      'SELECT * FROM products WHERE barcode = ? AND active = 1',
      [code]
    );
    if (!row) {
      res.status(404).json({
        error: `No se encontró ningún calzado con el código ${code}.`,
      });
      return;
    }

    res.json({ product: hydrateProduct(db, row) });
  });

  router.post(
    '/products/visual-search',
    requireAuth,
    upload.single('photo'),
    async (req, res: Response) => {
      try {
        let imageBuffer: Buffer | null = req.file?.buffer ?? null;
        if (!imageBuffer && typeof req.body?.imageBase64 === 'string') {
          const decoded = decodeBase64Image(req.body.imageBase64);
          imageBuffer = decoded?.buffer ?? null;
        }

        if (!imageBuffer || imageBuffer.length === 0) {
          res.status(400).json({
            error: 'Debes enviar una foto del calzado para el reconocimiento visual.',
          });
          return;
        }

        const rows = queryAll(db, 'SELECT * FROM products WHERE active = 1');
        const catalog: ProductWithSignature[] = rows.map((row) => {
          let signature: number[] | null = null;
          if (typeof row.visual_signature === 'string' && row.visual_signature) {
            try {
              signature = JSON.parse(row.visual_signature) as number[];
            } catch {
              signature = null;
            }
          }
          return {
            product: hydrateProduct(db, row),
            signature,
          };
        });

        const matches = await rankVisualMatches(imageBuffer, catalog, uploadsDir, 5);
        res.json({ matches });
      } catch (err) {
        console.error('Visual search error:', err);
        res.status(500).json({ error: 'Error procesando la imagen del calzado.' });
      }
    }
  );

  router.get('/products/:id', requireAuth, (req, res: Response) => {
    const id = Number(req.params.id);
    const row = queryOne(db, 'SELECT * FROM products WHERE id = ? AND active = 1', [
      id,
    ]);
    if (!row) {
      res.status(404).json({ error: 'Calzado no encontrado.' });
      return;
    }
    res.json({ product: hydrateProduct(db, row) });
  });

  router.post(
    '/products',
    requireAuth,
    requireAdmin,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { name, brand, category, color, price, barcode, description, imageBase64 } =
          req.body ?? {};
        if (!name || !brand || !category || price === undefined) {
          res.status(400).json({
            error: 'Nombre, marca, categoría y precio son obligatorios.',
          });
          return;
        }

        const numericPrice = Number(price);
        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
          res.status(400).json({ error: 'El precio debe ser un número válido >= 0.' });
          return;
        }

        const cleanBarcode =
          typeof barcode === 'string' && barcode.trim() ? barcode.trim() : null;
        if (cleanBarcode) {
          const dup = queryOne(
            db,
            'SELECT id FROM products WHERE barcode = ? AND active = 1',
            [cleanBarcode]
          );
          if (dup) {
            res.status(409).json({
              error: `Ya existe un producto con el código de barras ${cleanBarcode}.`,
            });
            return;
          }
        }

        let imageUrl: string | null = null;
        let visualSignature: string | null = null;

        let imageBuffer: Buffer | null = req.file?.buffer ?? null;
        let origName = req.file?.originalname || 'shoe.jpg';
        if (!imageBuffer && typeof imageBase64 === 'string' && imageBase64.trim()) {
          const decoded = decodeBase64Image(imageBase64.trim());
          if (decoded) {
            imageBuffer = decoded.buffer;
            origName = `shoe${decoded.ext}`;
          }
        }

        if (imageBuffer && imageBuffer.length > 0) {
          imageUrl = saveImageBuffer(uploadsDir, imageBuffer, origName);
          const sig = await extractVisualSignature(imageBuffer);
          visualSignature = JSON.stringify(sig);
        }

        db.run(
          `INSERT INTO products
           (name, brand, category, color, price, barcode, image_url, visual_signature, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(name).trim(),
            String(brand).trim(),
            String(category).trim(),
            String(color ?? '').trim(),
            numericPrice,
            cleanBarcode,
            imageUrl,
            visualSignature,
            description ? String(description).trim() : null,
          ]
        );
        const productId = getLastInsertId(db);

        const sizes = parseSizes(req.body?.sizes);
        for (const s of sizes) {
          db.run(
            'INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)',
            [productId, s.size, s.stock]
          );
          if (s.stock > 0) {
            db.run(
              'INSERT INTO stock_movements (product_id, size, delta, reason, user_id) VALUES (?, ?, ?, ?, ?)',
              [productId, s.size, s.stock, 'Inventario inicial', req.user!.userId]
            );
          }
        }

        persist();
        const created = queryOne(db, 'SELECT * FROM products WHERE id = ?', [productId]);
        res.status(201).json({ product: hydrateProduct(db, created!) });
      } catch (err) {
        console.error('Create product error:', err);
        res.status(500).json({ error: 'Error creando el producto.' });
      }
    }
  );

  router.put(
    '/products/:id',
    requireAuth,
    requireAdmin,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const existing = queryOne(
          db,
          'SELECT * FROM products WHERE id = ? AND active = 1',
          [id]
        );
        if (!existing) {
          res.status(404).json({ error: 'Calzado no encontrado.' });
          return;
        }

        const {
          name,
          brand,
          category,
          color,
          price,
          barcode,
          description,
          imageBase64,
        } = req.body ?? {};

        const cleanBarcode =
          barcode === undefined
            ? (existing.barcode as string | null)
            : typeof barcode === 'string' && barcode.trim()
            ? barcode.trim()
            : null;

        if (cleanBarcode) {
          const dup = queryOne(
            db,
            'SELECT id FROM products WHERE barcode = ? AND id != ? AND active = 1',
            [cleanBarcode, id]
          );
          if (dup) {
            res.status(409).json({
              error: `El código de barras ${cleanBarcode} pertenece a otro producto.`,
            });
            return;
          }
        }

        const numericPrice =
          price !== undefined ? Number(price) : Number(existing.price);
        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
          res.status(400).json({ error: 'Precio inválido.' });
          return;
        }

        let imageUrl = existing.image_url ? String(existing.image_url) : null;
        let visualSignature = existing.visual_signature
          ? String(existing.visual_signature)
          : null;

        let imageBuffer: Buffer | null = req.file?.buffer ?? null;
        let origName = req.file?.originalname || 'shoe.jpg';
        if (!imageBuffer && typeof imageBase64 === 'string' && imageBase64.trim()) {
          const decoded = decodeBase64Image(imageBase64.trim());
          if (decoded) {
            imageBuffer = decoded.buffer;
            origName = `shoe${decoded.ext}`;
          }
        }

        if (imageBuffer && imageBuffer.length > 0) {
          imageUrl = saveImageBuffer(uploadsDir, imageBuffer, origName);
          const sig = await extractVisualSignature(imageBuffer);
          visualSignature = JSON.stringify(sig);
        }

        db.run(
          `UPDATE products
           SET name = ?, brand = ?, category = ?, color = ?, price = ?, barcode = ?,
               image_url = ?, visual_signature = ?, description = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [
            name !== undefined ? String(name).trim() : String(existing.name),
            brand !== undefined ? String(brand).trim() : String(existing.brand),
            category !== undefined ? String(category).trim() : String(existing.category),
            color !== undefined ? String(color).trim() : String(existing.color),
            numericPrice,
            cleanBarcode,
            imageUrl,
            visualSignature,
            description !== undefined
              ? description
                ? String(description).trim()
                : null
              : (existing.description as string | null),
            id,
          ]
        );

        if (req.body?.sizes !== undefined) {
          const nextSizes = parseSizes(req.body.sizes);
          const oldSizes = queryAll<{ size: string; stock: number }>(
            db,
            'SELECT size, stock FROM product_sizes WHERE product_id = ?',
            [id]
          );
          const oldMap = new Map(oldSizes.map((s) => [s.size, Number(s.stock)]));

          db.run('DELETE FROM product_sizes WHERE product_id = ?', [id]);
          for (const s of nextSizes) {
            db.run(
              'INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)',
              [id, s.size, s.stock]
            );
            const prevStock = oldMap.get(s.size) ?? 0;
            const diff = s.stock - prevStock;
            if (diff !== 0) {
              db.run(
                'INSERT INTO stock_movements (product_id, size, delta, reason, user_id) VALUES (?, ?, ?, ?, ?)',
                [id, s.size, diff, 'Edición de inventario', req.user!.userId]
              );
            }
          }
        }

        persist();
        const updated = queryOne(db, 'SELECT * FROM products WHERE id = ?', [id]);
        res.json({ product: hydrateProduct(db, updated!) });
      } catch (err) {
        console.error('Update product error:', err);
        res.status(500).json({ error: 'Error actualizando el producto.' });
      }
    }
  );

  router.patch(
    '/products/:id/stock',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const { size, delta, reason } = req.body ?? {};
      const cleanSize = String(size ?? '').trim();
      const numericDelta = Math.trunc(Number(delta));

      if (!cleanSize || !Number.isFinite(numericDelta) || numericDelta === 0) {
        res.status(400).json({ error: 'Talla y variación de stock válidos requeridos.' });
        return;
      }

      if (req.user!.role !== 'admin' && numericDelta > 0) {
        res.status(403).json({
          error: 'Los vendedores solo pueden descontar pares por venta.',
        });
        return;
      }

      const productRow = queryOne(
        db,
        'SELECT * FROM products WHERE id = ? AND active = 1',
        [id]
      );
      if (!productRow) {
        res.status(404).json({ error: 'Calzado no encontrado.' });
        return;
      }

      const sizeRow = queryOne<{ id: number; stock: number }>(
        db,
        'SELECT id, stock FROM product_sizes WHERE product_id = ? AND size = ?',
        [id, cleanSize]
      );

      if (!sizeRow) {
        if (numericDelta < 0 || req.user!.role !== 'admin') {
          res.status(404).json({ error: `La talla ${cleanSize} no existe en este modelo.` });
          return;
        }
        db.run(
          'INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)',
          [id, cleanSize, numericDelta]
        );
      } else {
        const nextStock = Number(sizeRow.stock) + numericDelta;
        if (nextStock < 0) {
          res.status(400).json({
            error: `Stock insuficiente en talla ${cleanSize}. Disponible: ${sizeRow.stock}.`,
          });
          return;
        }
        db.run('UPDATE product_sizes SET stock = ? WHERE id = ?', [
          nextStock,
          sizeRow.id,
        ]);
      }

      db.run("UPDATE products SET updated_at = datetime('now') WHERE id = ?", [id]);
      db.run(
        'INSERT INTO stock_movements (product_id, size, delta, reason, user_id) VALUES (?, ?, ?, ?, ?)',
        [
          id,
          cleanSize,
          numericDelta,
          typeof reason === 'string' && reason.trim()
            ? reason.trim()
            : numericDelta < 0
            ? 'Venta registrada'
            : 'Reposición de inventario',
          req.user!.userId,
        ]
      );

      persist();
      const updated = queryOne(db, 'SELECT * FROM products WHERE id = ?', [id]);
      res.json({ product: hydrateProduct(db, updated!) });
    }
  );

  router.delete('/products/:id', requireAuth, requireAdmin, (req, res: Response) => {
    const id = Number(req.params.id);
    const existing = queryOne(
      db,
      'SELECT id FROM products WHERE id = ? AND active = 1',
      [id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Calzado no encontrado.' });
      return;
    }

    db.run("UPDATE products SET active = 0, updated_at = datetime('now') WHERE id = ?", [
      id,
    ]);
    persist();
    res.json({ ok: true });
  });

  router.get('/movements', requireAuth, requireAdmin, (_req, res: Response) => {
    const movements = listRecentMovements(db, 50);
    res.json({ movements });
  });

  return router;
}
