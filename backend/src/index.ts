import 'dotenv/config';
import { createDatabase } from './db';
import { createApp } from './app';

async function main() {
  const port = Number(process.env.PORT || 4000);
  const appDb = await createDatabase();
  const app = createApp(appDb);

  app.listen(port, '0.0.0.0', () => {
    console.log(`API de Inventario de Calzados escuchando en http://0.0.0.0:${port}`);
    console.log('Usuarios iniciales -> Admin: admin / admin123 | Vendedor: vendedor / venta123');
  });
}

main().catch((err) => {
  console.error('Error iniciando servidor:', err);
  process.exit(1);
});
