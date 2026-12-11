import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { AppDatabase, getLastInsertId, queryAll, queryOne, serializeUser } from '../db';
import {
  AuthenticatedRequest,
  requireAdmin,
  requireAuth,
  signToken,
} from '../middleware/auth';
import { UserRole } from '../types';

export function createAuthRouter(appDb: AppDatabase): Router {
  const router = Router();
  const { db, persist } = appDb;

  router.post('/auth/login', (req, res: Response) => {
    const { username, password } = req.body ?? {};
    if (!username || !password) {
      res.status(400).json({ error: 'Usuario y contraseña requeridos.' });
      return;
    }

    const row = queryOne<Record<string, unknown>>(
      db,
      'SELECT * FROM users WHERE username = ?',
      [String(username).trim().toLowerCase()]
    );

    if (!row || Number(row.active) !== 1) {
      res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
      return;
    }

    const valid = bcrypt.compareSync(String(password), String(row.password_hash));
    if (!valid) {
      res.status(401).json({ error: 'Credenciales inválidas.' });
      return;
    }

    const user = serializeUser(row as never);
    const token = signToken({
      userId: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
    });

    res.json({ token, user });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const row = queryOne(db, 'SELECT * FROM users WHERE id = ?', [req.user!.userId]);
    if (!row) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    res.json({ user: serializeUser(row) });
  });

  router.get('/users', requireAuth, requireAdmin, (_req, res: Response) => {
    const rows = queryAll(db, 'SELECT * FROM users ORDER BY id ASC');
    res.json({ users: rows.map(serializeUser) });
  });

  router.post('/users', requireAuth, requireAdmin, (req, res: Response) => {
    const { name, username, password, role } = req.body ?? {};
    if (!name || !username || !password) {
      res.status(400).json({ error: 'Nombre, usuario y contraseña requeridos.' });
      return;
    }

    const normalizedUsername = String(username).trim().toLowerCase();
    const userRole: UserRole = role === 'admin' ? 'admin' : 'seller';
    const existing = queryOne(db, 'SELECT id FROM users WHERE username = ?', [
      normalizedUsername,
    ]);
    if (existing) {
      res.status(409).json({ error: 'Ese nombre de usuario ya existe.' });
      return;
    }

    const hash = bcrypt.hashSync(String(password), 10);
    db.run(
      'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      [String(name).trim(), normalizedUsername, hash, userRole]
    );
    const newId = getLastInsertId(db);
    persist();

    const created = queryOne(db, 'SELECT * FROM users WHERE id = ?', [newId]);
    res.status(201).json({ user: serializeUser(created!) });
  });

  router.patch('/users/:id', requireAuth, requireAdmin, (req, res: Response) => {
    const id = Number(req.params.id);
    const existing = queryOne(db, 'SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }

    const { active, password, name } = req.body ?? {};
    if (typeof active === 'boolean') {
      db.run('UPDATE users SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
    }
    if (typeof name === 'string' && name.trim()) {
      db.run('UPDATE users SET name = ? WHERE id = ?', [name.trim(), id]);
    }
    if (typeof password === 'string' && password.length >= 4) {
      const hash = bcrypt.hashSync(password, 10);
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]);
    }

    persist();
    const updated = queryOne(db, 'SELECT * FROM users WHERE id = ?', [id]);
    res.json({ user: serializeUser(updated!) });
  });

  return router;
}
