# 🍑 SIGAT Web — Vigilancia del durazno

Frontend web del **Sistema de Información para la Gestión y Análisis de la Vigilancia Fitosanitaria (SIGAT)**, orientado al seguimiento del cultivo de durazno y la vigilancia de la mosca del Mediterráneo (*Ceratitis capitata*).

Aplicación SPA desarrollada con **React + Vite + TypeScript**, que consume la API del backend (`/api/v1`).

## ✨ Funcionalidades

La plataforma permite gestionar actividades de vigilancia fitosanitaria según el rol del usuario:

- **Administrador:** gestión de usuarios, operación y consulta administrativa.
- **Agrónomo / supervisor:** consulta y seguimiento de información técnica/campo.
- **Productor:** consulta de información del cultivo y registros asociados.
- **Técnico:** opera principalmente desde la app móvil (la web consume la misma API).

La web obtiene la información desde el backend SIGAT (sin datos operativos inventados).

## 🛠️ Tecnologías y versiones (actuales)

- **React** `^19.3.1`
- **React DOM** `^19.3.1`
- **React Router DOM** `^7.18.5`
- **TypeScript** `~7.0.2`
- **Vite** `^8.3.5`
- **Tailwind CSS** `^4.3.3` (`@tailwindcss/vite`)
- **TanStack Query** `^5.105.0`
- **Lucide React** `^1.62.0`
- **Vitest** `5.0.4` + `jsdom`
- **Oxlint** `^1.89.0`
- **Node.js** requerido: `>=20.19` (ver `package.json`)

## 📁 Estructura del proyecto

```text
web-frontend-sigat/
├── public/                          # Recursos públicos (favicon, etc.)
├── src/
│   ├── app/                         # App shell, rutas, guards/auth
│   ├── assets/                      # Recursos gráficos
│   ├── config/                      # Configuración (API URL/entorno)
│   ├── core/                        # Componentes/utilidades compartidas
│   ├── data/                        # Cliente HTTP y acceso a API
│   ├── features/                    # Módulos por rol/dominio
│   │   ├── admin/
│   │   ├── agronomist/
│   │   ├── producer/
│   │   └── shared/
│   ├── index.css                    # Estilos globales
│   ├── main.tsx                     # Entrada de la app
│   └── vite-env.d.ts
├── docker/                          # Script runtime Nginx (config de API)
│   └── 40-sigat-config.sh
├── .env.example                     # Variables de entorno ejemplo
├── Dockerfile                       # Build + Nginx
├── nginx.conf                       # Config Nginx base
├── nginx-security-headers.conf      # Headers de seguridad
├── package.json                     # Scripts y dependencias
├── vite.config.ts                   # Configuración Vite
├── vitest.config.ts                 # Configuración tests
├── tsconfig*.json
└── README.md
```

## 🚀 Instalación y ejecución

### Requisitos

- Node.js `20.19+`
- npm
- Backend SIGAT corriendo y accesible

### 1. Clonar el repositorio

```bash
git clone <url-del-repositorio-web>
cd web-frontend-sigat
```

### 2. Instalar dependencias

```bash
npm ci
```

### 3. Configurar variables de entorno

```bash
cp .env.example .env
```

Variables (`.env`):

| Variable | Valor recomendado (local) | Descripción |
|---|---|---|
| `VITE_API_URL` | `/api/v1` | URL base de la API consumida por el frontend |
| `VITE_DEV_API_PROXY` | `http://localhost:8000` | Destino del proxy de Vite en desarrollo (`/api`) |
| `VITE_API_TIMEOUT_MS` | `20000` | Timeout de peticiones (ms) |

> Las variables `VITE_*` quedan expuestas en el build del frontend. No poner secretos.

### 4. Iniciar en desarrollo

```bash
npm run dev
```

Abrir: `http://localhost:5173`

### 5. Credenciales QA (si backend se inicializó en dev/pruebas)

Si el backend ejecutó `alembic upgrade head` en desarrollo/pruebas, existen usuarios QA:

- `admin.qa` / `QaSigat2026!Admin` (ADMINISTRADOR)
- `agronomo.qa` / `QaSigat2026!Agro` (AGRONOMO_SUPERVISOR)
- `tecnico.qa` / `QaSigat2026!Tec` (TECNICO)
- `productor.qa` / `QaSigat2026!Prod` (PRODUCTOR)

## 📜 Comandos disponibles

| Comando | Función |
|---|---|
| `npm run dev` | Levanta Vite en desarrollo |
| `npm run build` | Compila TypeScript y genera build de producción |
| `npm run typecheck` | Verifica tipos (`tsc -b`) |
| `npm run lint` | Lint con Oxlint |
| `npm run test` | Ejecuta tests con Vitest |
| `npm run preview` | Previsualiza build |
| `npm run check` | typecheck + lint + test + build |

## 🔌 Funcionamiento (resumen)

- En desarrollo, Vite sirve la web en `5173` y proxya `/api` al backend (`VITE_DEV_API_PROXY`).
- El frontend consume la API SIGAT bajo `/api/v1`.
- La autenticación y autorización se validan en backend.

## 📦 Despliegue

- Build de producción: `npm run build` (genera `dist/`).
- Imagen Docker incluida (`Dockerfile`) con Nginx.
- `docker/40-sigat-config.sh` ajusta configuración runtime de API/proxy según variables de entorno del contenedor.

## 🔐 Seguridad

- No publicar `.env` ni credenciales.
- No incluir secretos en variables `VITE_*`.
- Usar HTTPS en producción.

---

**SIGAT Web — Sistema de Información para la Gestión y Análisis de la Vigilancia Fitosanitaria.**
