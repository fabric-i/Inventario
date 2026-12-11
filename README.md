# CalzadoStock — Control de Inventario para Tienda de Calzados

Aplicación multiplataforma (**Android, iOS y Web**) construida en **TypeScript** con **React Native (Expo)** y backend en **Node.js + Express + SQLite**.

## Características principales

- **Control de acceso por roles:**
  - **Administrador (Dueño):** Crea y edita modelos, cambia precios, asigna códigos de barras, sube fotos de referencia, ajusta stock por talla y gestiona usuarios/vendedores.
  - **Vendedor (Empleado):** Escanea calzados para consultar precio, color y tallas disponibles en tiempo real, y puede descontar 1 par al registrar una venta (sin permiso para alterar precios ni borrar productos).
- **Escaneo híbrido con cámara:**
  - **Código de barras / QR:** Lectura en tiempo real (EAN-13, EAN-8, UPC, Code128, QR) o búsqueda manual.
  - **Reconocimiento visual por foto (para sandalias/calzados sin código):** Compara la fotografía contra las fotos de referencia del catálogo mediante descriptor visual local (color espacial, histograma y silueta) y devuelve los modelos más parecidos con su porcentaje de similitud. Opcionalmente soporta re-ranking con **Gemini Vision** configurando `GEMINI_API_KEY` en `backend/.env`.
- **Control de stock por talla:** Cada modelo maneja su inventario independiente por talla (ej. `35`, `36`, `37`, `38`...) con historial de movimientos.

---

## Cómo ejecutar en desarrollo

### 1. Iniciar el Backend (API + Base de datos)
```powershell
cd backend
npm run dev
```
La API queda escuchando en `http://localhost:4000` (y en tu red local `http://<IP-DE-TU-PC>:4000`).

**Usuarios iniciales de prueba:**
- **Dueño (Admin):** `admin` / `admin123`
- **Vendedor:** `vendedor` / `venta123`

> **Opcional (IA Gemini):** Copia `backend/.env.example` a `backend/.env` y agrega tu `GEMINI_API_KEY` para potenciar el reconocimiento visual con IA multimodal.

### 2. Iniciar la App (Expo Go o Web)
En otra terminal:
```powershell
cd mobile
npm start
```
- **En tu celular (Android/iOS):** Instala **Expo Go**, escanea el QR que aparece en consola y, en la pantalla de login, toca **"Configurar IP del servidor"** para poner `http://<IP-DE-TU-PC>:4000` (por ejemplo `http://192.168.1.15:4000`).
- **En navegador Web (PC):** Presiona `w` en la terminal de Expo o ejecuta `npm run web`.

---

## Cómo subir el proyecto a GitHub

1. Si aún no tienes Git instalado en Windows, descárgalo desde [git-scm.com](https://git-scm.com/download/win) (o ejecuta `winget install --id Git.Git -e` en PowerShell) y reinicia la terminal.
2. Crea un repositorio nuevo en GitHub (sin README ni `.gitignore`, ya están incluidos aquí).
3. En la carpeta raíz del proyecto (`3deMayo`), ejecuta:
   ```powershell
   git init
   git add . aaaa
   git commit -m "Inicial: app de inventario de calzados (backend + mobile)"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
   git push -u origin main
   ```

---

## Cómo generar y descargar el APK para Android

Tienes **dos formas** listas y configuradas en el proyecto (sin necesidad de instalar Android Studio en tu PC):

### Opción A: Automático y gratis en GitHub Actions (recomendado)
Al hacer `git push` a GitHub, el workflow [build-apk.yml](.github/workflows/build-apk.yml) compila el APK automáticamente en la nube de GitHub:
1. En tu repositorio de GitHub, abre la pestaña **Actions**.
2. Entra a la ejecución de **Build Android APK** (también puedes lanzarla manualmente con el botón **Run workflow** e indicar ahí una URL fija del servidor si ya subiste el backend a la nube).
3. Al terminar, baja a **Artifacts** y descarga **`CalzadoStock-Android-APK`** (dentro viene `app-release.apk`).
4. Pasa ese archivo `.apk` a los celulares Android de tus vendedores (o compártelo por Google Drive / WhatsApp) e instálalo.

### Opción B: Usando Expo EAS Build
```powershell
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```
Al terminar la compilación, EAS te dará un enlace directo y un código QR para descargar e instalar el `.apk` en cualquier teléfono Android.

> **Nota sobre la conexión del APK:** En la pantalla de inicio de sesión del APK, toca **"Configurar IP del servidor"** para apuntar al backend (por ejemplo `http://192.168.1.15:4000` si el servidor corre en la PC de la tienda bajo el mismo Wi-Fi, o `https://tu-backend.onrender.com` si lo subes a un hosting en la nube). La app ya incluye soporte para conexiones HTTP locales en Android.
