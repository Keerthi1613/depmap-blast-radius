# DepMap: Service Dependency and Blast-Radius Visualizer

**Know what breaks before you change it.**

DepMap is a MERN application that maps how services depend on each other. Click a service to see every service a change would reach, the path it takes and who owns it.

**Live demo:** [depmap-app.onrender.com](https://depmap-app.onrender.com)

![Dependency graph with blast radius highlighted](docs/dashboard.png)

## Why this project / Problem it solves

In distributed systems, dependency knowledge often lives in people’s heads or scattered docs. Before changing an API, schema, or database, engineers struggle to answer three questions quickly: what depends on it, how far the failure travels, and who needs to be notified.

DepMap solves this by giving teams a single source of truth to map service relationships, block circular dependencies before they enter the graph, compute shortest blast-radius paths with BFS, and record change notices tied to service owners.

## Features

- Interactive dependency graph with `sync`, `async` and `db` edge filters and a focus mode
- Blast-radius analysis with shortest impact paths and hop counts
- Server-side rejection of circular dependencies
- Change notices saved in MongoDB, with owners to notify
- One-click copy of owners and impact paths
- Search, owner and tier filters, auto-layout and JSON export
- JWT admin authentication, light and dark themes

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
