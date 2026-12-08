# ThresholdIQ — Threshold-Based Alert Management System

FSD-44 assignment implementation. ThresholdIQ lets administrators configure numeric limits and operators submit readings that are evaluated by the backend. Readings, thresholds and alerts are persisted in MongoDB.

## Technology stack
- Frontend: HTML, CSS and vanilla JavaScript
- Backend: Node.js, Express 5
- Database: MongoDB Atlas with Mongoose
- Authentication: JWT and bcryptjs

## Roles and permissions
- **OPERATOR**: register/login, view configured devices, submit numeric readings, view readings and alerts associated with their own submissions, acknowledge or resolve their own alerts.
- **ADMIN**: login, configure devices and min/max thresholds, view all readings and alerts, acknowledge or resolve alerts.
- Public registration always creates an OPERATOR. ADMIN creation is restricted to the one-time bootstrap endpoint and a server-side secret.

## Project structure
- `index.html`, `login.html`, `style.css`, `app.js`, `api.js`: frontend
- `backend/server.js`: Express app, CORS, JWT middleware and route registration
- `backend/auth.js`: registration, login, admin bootstrap and current-user endpoint
- `backend/models/`: MongoDB schemas for users, devices, readings and alerts
- `backend/controllers/`: database-backed business logic
- `backend/routes/`: API route definitions
- `backend/config/database.js`: MongoDB connection

## Run locally
1. Install Node.js 18 or newer.
2. Open a terminal in the repository's `backend` directory.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Set the following values in `.env`:
   - `MONGO_URI`: MongoDB connection string for the `thresholdiq` database.
   - `JWT_SECRET`: a unique random secret of at least 32 characters.
   - `ADMIN_BOOTSTRAP_KEY`: a separate unique random secret.
   - `CLIENT_ORIGIN`: comma-separated frontend origins, for example `http://localhost:5500,http://127.0.0.1:5500`.
6. Start the API with `npm run dev`. The default API address is `http://localhost:5000`.
7. Serve the repository root using VS Code Live Server and open `login.html`. The default frontend API URL is `http://localhost:5000/api`. For a hosted API, define `window.THRESHOLDIQ_API_URL` before loading `api.js`.

### Create the first administrator
With the backend running and `ADMIN_BOOTSTRAP_KEY` configured, send a one-time request to `POST /api/auth/bootstrap-admin` with JSON body `{"name":"Administrator","email":"admin@example.com","password":"use-a-strong-password"}` and header `x-admin-bootstrap-key: YOUR_ADMIN_BOOTSTRAP_KEY`. This endpoint refuses to create another ADMIN once one exists. Do not commit or share the bootstrap key.

After the administrator is created, sign in through `login.html`. New accounts created through the registration form are OPERATOR accounts.

## API endpoints
All endpoints are prefixed with `/api`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register an OPERATOR |
| POST | `/auth/login` | Public | Sign in and receive a JWT |
| POST | `/auth/bootstrap-admin` | Bootstrap secret; first ADMIN only | Create the initial ADMIN |
| GET | `/auth/me` | Authenticated | Get the signed-in user |
| GET | `/health` | Public | API health check |
| GET | `/devices` | Authenticated | List configured devices |
| POST | `/devices` | ADMIN | Create a device and its thresholds |
| PUT | `/devices/:deviceId` | ADMIN | Update min/max thresholds |
| DELETE | `/devices/:deviceId` | ADMIN | Delete a device |
| POST | `/sensors` | Authenticated | Store and evaluate a numeric reading |
| GET | `/sensors` | Authenticated | ADMIN sees all; OPERATOR sees own readings |
| GET | `/alerts` | Authenticated | ADMIN sees all; OPERATOR sees own alerts |
| PATCH | `/alerts/:id/acknowledge` | Owner or ADMIN | Acknowledge an alert |
| PATCH | `/alerts/:id/resolve` | Owner or ADMIN | Resolve an alert |

## Database collections
- `users`: name, unique email, password hash, role
- `devices`: unique device ID, name, type, unit, min/max thresholds, latest value and last-seen time
- `sensors`: device ID, numeric value, unit, evaluated severity, submitting user and timestamp
- `alerts`: device, violating value, severity, status, creating user and timestamps

## Threshold and alert business rule
The backend loads the device's saved min/max values from MongoDB for every submitted reading. A reading below the minimum or above the maximum creates or updates an alert automatically. A reading returning to the configured range resolves the active alert. The client cannot supply or override threshold limits, and there is no manual alert-creation endpoint. The backend currently labels near-limit and out-of-range readings as WARNING or CRITICAL using a 10% threshold margin.

## Security
- All protected API routes require a valid JWT.
- ADMIN-only device management is enforced by backend middleware, not just by hiding frontend controls.
- Operators can only retrieve and update alerts associated with their own account.
- Passwords are hashed; never commit `.env`, MongoDB credentials, JWT secrets or the bootstrap key.

## Deployment
Production frontend and backend deployment URLs are not yet configured. Add the verified live URLs here after deploying the frontend and API, configuring production environment variables and connecting the hosted API to MongoDB Atlas. Do not treat the local development URLs as production links.
