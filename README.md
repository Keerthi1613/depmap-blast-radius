# DepMap — Service Dependency & Blast Radius Visualizer

An interactive full-stack MERN application that visualizes microservice dependencies and computes transitive **blast radius** impact in real time.

## Features
- **Interactive Dependency Graph:** Built with React Flow featuring tier-colored nodes, animated edges, minimap, zoom/pan controls, and persisted drag-and-drop node positions.
- **Blast Radius Inspector:** Click any service node to compute and highlight all downstream impacted services via BFS graph traversal, along with deduplicated service owners to notify.
- **Live Graph Management:** Add new services, connect dependencies (`sync`, `async`, `db`) with cycle, duplicate, and ObjectId validation, and delete services or edges directly from the UI.
- **Cloud Persistence & Security:** Backed by MongoDB Atlas with Express & Mongoose REST APIs, `helmet`, CORS allowlisting, rate-limited login, JWT route guards, and centralized JSON error handling.

## Tech Stack
- **Frontend:** React, Vite, React Flow, Axios
- **Backend:** Node.js, Express.js, Mongoose, Jest, Supertest
- **Database:** MongoDB Atlas

## Project Structure
depmap/
├── backend/       # Express API, Mongoose models, blast radius logic, seed.js & tests
└── frontend/      # React + Vite + React Flow UI

## Getting Started

### 1. Backend
cd backend
npm install

Create a `.env` file inside `backend/`:
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret
CORS_ORIGIN=http://localhost:5173

Run the idempotent seed script (safe to re-run; preserves existing service metadata/positions and skips duplicate edges), run tests, and start the server:
node seed.js
npx jest --runInBand
node server.js

### 2. Frontend
Open a second terminal:
cd frontend
npm install

Optionally create a `.env` file inside `frontend/`:
VITE_API_URL=http://localhost:5000/api

Start the dev server:
npm run dev

Open `http://localhost:5173` in your browser.

## API Endpoints
- `GET /api/health` — Health check
- `GET /api/services` — List all services
- `POST /api/services` — Create a service
- `PATCH /api/services/:id` — Update a service (allowlisted fields, including node position)
- `DELETE /api/services/:id` — Delete a service and its connected edges
- `GET /api/services/:id/blast-radius` — Compute downstream blast radius
- `GET /api/dependencies` — List all dependencies
- `POST /api/dependencies` — Create a dependency edge (auth required; `400` invalid ID/cycle, `409` duplicate)
- `DELETE /api/dependencies/:id` — Delete a dependency edge (auth required)