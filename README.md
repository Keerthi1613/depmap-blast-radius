# DepMap — Service Dependency & Blast Radius Visualizer

An interactive full-stack MERN application that visualizes microservice dependencies and computes transitive **blast radius** impact in real time.

## Features
- **Interactive Dependency Graph:** Built with React Flow featuring tier-colored nodes, animated edges, minimap, zoom/pan controls, and persisted drag-and-drop node positions.
- **Blast Radius Inspector:** Click any service node to compute and highlight all downstream impacted services via graph traversal.
- **Live Graph Management:** Add new services, connect dependencies (`sync`, `async`, `db`), and delete services directly from the UI.
- **Cloud Persistence:** Backed by MongoDB Atlas with Express & Mongoose REST APIs.

## Tech Stack
- **Frontend:** React, Vite, React Flow, Axios
- **Backend:** Node.js, Express.js, Mongoose
- **Database:** MongoDB Atlas

## Project Structure
```text
depmap/
├── backend/       # Express API, Mongoose models, blast radius logic & seed script
└── frontend/      # React + Vite + React Flow UI
```

## Getting Started

### 1. Backend
```bash
cd backend
npm install
```
Create a `.env` file inside `backend/`:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
```
Seed the database and start the server:
```bash
node scripts/seed.js
npm run dev
```

### 2. Frontend
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

## API Endpoints
- `GET /api/health` — Health check
- `GET /api/services` — List all services
- `POST /api/services` — Create a service
- `PATCH /api/services/:id` — Update a service (including node position)
- `DELETE /api/services/:id` — Delete a service
- `GET /api/services/:id/blast-radius` — Compute downstream blast radius
- `GET /api/dependencies` — List all dependencies
- `POST /api/dependencies` — Create a dependency edge