# DepMap: Service Dependency and Blast-Radius Visualizer

**Know what breaks before you change it.**

DepMap is a MERN application that maps how services depend on each other. Click a service to see every service a change would reach, the path it takes and who owns it.

**Live demo:** [depmap-app.onrender.com](https://depmap-app.onrender.com)

![Dependency graph with blast radius highlighted](docs/dashboard.png)

## Why this project / Problem it solves

In distributed systems, dependency knowledge often lives in people’s heads or scattered docs. Before changing an API, schema, or database, engineers struggle to answer three critical questions quickly: what depends on it, how far a failure will travel, and who needs to be notified?

DepMap acts as a single source of truth—mapping service relationships interactively, supporting **Git manifest imports**, rejecting circular dependencies before persistence, computing shortest blast-radius paths with BFS, and tying saved change notices directly to service owners.

## Key Features

- **Interactive Dependency Graph:** Visualize services with `sync`, `async`, and `db` edge filters, plus a focus mode that dims unrelated nodes to reduce noise.
- **BFS Blast-Radius Analysis:** Click any service to compute every downstream dependency, the exact shortest impact path, and total hop counts in real time.
- **Git Manifest Import:** Admins can import and sync service topologies directly from a Git manifest using the built-in **Git import** drawer.
- **Strict Cycle Prevention:** Server-side validation rejects any edge that would introduce a circular dependency before it can be saved.
- **Change Notices & Notifications:** Save planned change notices in MongoDB alongside impacted services and owners to notify.
- **Incident-Ready Exports:** One-click copy for owners and impact paths (ready for Slack/PRs), plus full JSON export.
- **Navigation & Controls:** Split-zone layout with searchable service, owner, and tier dropdowns, plus automatic graph layout (with undo) for fast exploration.
- **Security & UX:** JWT-based admin authentication enforced on the backend, with tailored light and dark theme support and a subtle cursor-reactive spotlight in light mode.

## How it works

An arrow `A → B` means **B depends on A**, so a change in A flows to B.

`User DB → Auth API → Orders API → Payments API → Analytics Worker`

A breadth-first search from the selected service finds each affected service and its shortest path.

## Tech stack and architecture

**Frontend:** React (Vite), React Flow, Axios
**Backend:** Node.js, Express, MongoDB (Mongoose), JWT
**Testing:** Jest, Supertest

```mermaid
flowchart LR
  UI[React app] -->|REST + JWT| API[Express API]
  API --> BFS[Blast-radius service]
  API --> DB[(MongoDB)]
```

## Run locally

Requires Node.js 20.19+ (or 22.12+) and MongoDB.

```bash
git clone https://github.com/Keerthi1613/depmap-blast-radius.git
cd depmap-blast-radius
```

Create `backend/.env`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=a_long_random_string
ADMIN_EMAIL=your_admin_email
ADMIN_PASSWORD=your_admin_password
CORS_ORIGIN=http://localhost:5173
```

Start the backend:

```bash
cd backend
npm install
npm run seed
npm start
```

Start the frontend in a second terminal, from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with the admin details from `.env`.

## Testing

Run `npm test` inside `backend/`. The tests cover impact paths, cycle rejection, invalid tokens and role checks, using a mocked database.

## Screenshots

### Login
![Login screen](docs/login.png)

### Change notice
![Change notice](docs/change-notice.png)

## Known limitations

- Services and dependencies are entered manually
- The whole graph is loaded for each blast-radius request
- There is a single admin account

## AI development experience (Code0)

I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) for these tasks:

| Task | How Code0 helped | What I verified | Outcome |
|---|---|---|---|
| Auth and cycle checks | Drafted route guards, JWT checks and cycle validation | Ran tests and tried missing and invalid tokens | Protected writes and blocked cycles |
| Blast radius and UI | Helped connect API responses to the graph | Checked paths, hop counts and network calls | Working impact highlighting |
| Render deployment and CORS | Helped trace environment variable mismatches | Checked Atlas access, fixed `CORS_ORIGIN` and tested login | Working live deployment |
