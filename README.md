# GriidAi Frontend

The modern, interactive web interface for the GriidAi platform. Built with React, TypeScript, and Vite, it provides a high-performance geospatial workbench for data engineering and AI-driven analysis.

## Architecture Highlights

- **Map-Centric Interface**: High-performance vector and raster rendering using MapLibre GL and PMTiles.
- **Real-time Updates**: Live task progress and AI agent feedback powered by Server-Sent Events (SSE).
- **Redux State Management**: Centralized management of complex map layers, user sessions, and tool configurations.
- **Dynamic Tool Canvas**: A flexible UI for configuring and generating custom geospatial tools.
- **Responsive Layout**: A modern, dark-themed UI built with Tailwind CSS and HeroUI.

## Project Structure

- `src/` - Application source code
  - `components/` - Reusable UI components (Modals, Editors, Loaders)
  - `pages/` - Main view components (Session, AdminDashboard, ResetPassword)
  - `context/` - React Context providers (Auth, SSE)
  - `hooks/` - Custom React hooks for business logic and map interactions
  - `services/` - External service managers (UploadTaskManager)
  - `redux/` - Redux store, slices, and selectors
  - `types/` - TypeScript interface and type definitions
  - `utils/` - Shared helper functions (GIS utils, formatting, validation)
- `public/` - Static assets (Icons, Logos)
- `docker/` - Docker configuration files

## Requirements

- Node.js v20+
- npm (v10+)

## Local Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Configuration

Copy the example environment file and update it with your local settings:

```bash
cp .env.example .env
```

Ensure `VITE_API_BASE_URL` points to your running backend (default: `http://localhost:8000/api/v1`).

### 3. Start Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:5173`.

### 4. Code Quality

Run the linter to ensure code standards:

```bash
npm run lint
```

## Production Build

To create an optimized production bundle:

```bash
npm run build
```

The output will be generated in the `dist/` directory, ready for deployment.

## Docker

You can also run the frontend using Docker:

```bash
docker compose up --build
```
