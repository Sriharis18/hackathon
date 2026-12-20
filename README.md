# FlowPilot AI — Intelligent Business Workflow Automation Platform

**Problem Statement:** *"The Unseen Machinery: Where Intent Goes to Wait"*

FlowPilot AI is a full-stack enterprise workflow automation platform built for **Nexora Technologies Pvt. Ltd.** It captures incoming employee requests in natural language or structured forms, validates them against live organisational policies in MySQL, generates conditional multi-department workflows, coordinates human approvals and departmental task queues, and streams real-time progress and audit history via REST + Socket.IO.

---

## 1. Architecture Overview

- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Recharts, Framer Motion, React Hot Toast, Axios, Socket.IO Client.
- **Backend:** Node.js, Express.js, MySQL (`mysql2/promise` connection pooling + ACID transactions), JWT Authentication + token revocation, `bcrypt` password hashing, `zod` request validation, `helmet`, `cors`, Socket.IO.
- **Database:** Normalised 13-table MySQL schema (`flowpilot_ai`) covering departments, roles, users, vendors, policies, requests, workflows, workflow_tasks, approvals, notifications, execution_logs, request_attachments, and revoked_tokens.
- **Security Note:** Backend issues an HTTP-only cookie (`flowpilot_token`) AND returns a bearer JWT for local cross-origin development convenience (stored in `sessionStorage` in the React dev demo). For production deployments, serve frontend and backend on the same origin and rely strictly on `HttpOnly; Secure; SameSite=Strict` cookies.

---

## 2. Folder Structure

```text
hakathon/
├── index.html
├── package.json
├── tailwind.config.js
├── src/                        # React + Vite Frontend
│   ├── components/common/      # Modals, StatusBadges, WorkflowTimeline, StatCards
│   ├── contexts/AppContext.jsx # Central API + Socket.IO synchronized workspace state
│   ├── data/constants.js       # Role definitions, categories, demo account shortcuts
│   ├── layouts/AppLayout.jsx   # Collapsible sidebar, search, notifications, profile menu
│   ├── pages/                  # Dashboards, Create Request, Approvals, Tracking, Policies, Analytics, Audit
│   ├── services/api.js         # Axios client with JWT + credentials
│   └── utilities/              # Formatters & RBAC route guards
└── backend/                    # Express + MySQL Backend
    ├── .env.example
    ├── package.json
    ├── postman_collection.json
    └── src/
        ├── config/             # database.js (mysql2 pool + transactions), environment.js
        ├── controllers/        # 12 REST controllers
        ├── middleware/         # authenticate.js, authorize.js, validateRequest.js, errorHandler.js
        ├── models/             # SQL data models
        ├── routes/             # Express routers
        ├── seeds/              # schema.sql + seedDatabase.js
        ├── services/           # workflowEngine, policyEngine, aiService, escalationService, auditService
        ├── utils/              # generateRequestId.js, responseHandler.js
        ├── app.js
        └── server.js
```

---

## 3. Prerequisites

- **Node.js** v18+ (tested with v24.13.0)
- **MySQL Server** 8.0+ running on `127.0.0.1:3306`

---

## 4. Setup & Installation

### Step 1: Configure Backend Environment
Copy `backend/.env.example` to `backend/.env` and enter your MySQL credentials:

```env
NODE_ENV=development
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_ROOT_PASSWORD
DB_NAME=flowpilot_ai

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=12h

AI_PROVIDER=mock
AI_API_KEY=
```

### Step 2: Install Dependencies & Seed MySQL Database
```powershell
# Install backend packages and create + seed flowpilot_ai MySQL database
cd backend
npm install
npm run seed
cd ..

# Install frontend packages
npm install
```

`npm run seed` executes `backend/src/seeds/schema.sql` (creating `flowpilot_ai` and all tables) and populates:
- 10 Roles & 6 Departments (HR, IT, Finance, Procurement, Operations, Management)
- 1 Super Admin, 1 Company Admin, 2 Management Approvers, 5 Reporting Managers, 5 Department Leads, and 15 Employees (including **Rahul Sharma**)
- 10 Approved Vendors, 6 Governance Policies, and 7 Multi-Stage Sample Requests with consistent workflows, tasks, approvals, notifications, and audit logs.

### Step 3: Start Both Servers
Open two terminals in the project root:

**Terminal 1 — Backend (http://localhost:5000):**
```powershell
cd backend
npm run dev
```

**Terminal 2 — Frontend (http://localhost:5173):**
```powershell
npm run dev
```

---

## 5. Demo Login Credentials (Shared Password: `Demo@123`)

| Role | Email | User |
| :--- | :--- | :--- |
| Super Admin | `superadmin@flowpilot.demo` | Ananya Sharma |
| Company Admin | `admin@flowpilot.demo` | Rajesh Khanna |
| Employee | `employee@flowpilot.demo` | Aarav Mehta |
| Employee (Phase 17 Demo) | `rahul.sharma@nexora.tech` | Rahul Sharma |
| Reporting Manager | `manager@flowpilot.demo` | Priya Nair |
| HR Department | `hr@flowpilot.demo` | Meera Menon |
| IT Department | `it@flowpilot.demo` | Vikram Patel |
| Procurement Department | `procurement@flowpilot.demo` | Kavita Iyer |
| Finance Department | `finance@flowpilot.demo` | Arjun Deshmukh |
| Operations Department | `operations@flowpilot.demo` | Rohan Kulkarni |
| Management / Senior Approver | `management@flowpilot.demo` | Siddharth Verma |

---

## 6. Key API Endpoints

Import `backend/postman_collection.json` into Postman to test every route.

- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`
- **Requests & Tracking:** `POST /api/requests`, `GET /api/requests`, `GET /api/requests/my-requests`, `GET /api/requests/:id`, `PUT /api/requests/:id`, `GET /api/requests/:id/tracking`, `GET /api/tracking/:requestId`, `GET /api/requests/:id/history`, `POST /api/requests/:id/clarify-response`, `POST /api/requests/:id/escalate`
- **AI Analysis:** `POST /api/ai/analyse-request`
- **Workflows & Tasks:** `GET /api/workflows`, `GET /api/tasks/my-tasks`, `GET /api/tasks/department/:departmentId`, `GET /api/tasks/:id`, `PUT /api/tasks/:id/assign`, `PUT /api/tasks/:id/start`, `PUT /api/tasks/:id/complete`, `PUT /api/tasks/:id/comment`
- **Approvals:** `GET /api/approvals/pending`, `GET /api/approvals/history`, `POST /api/approvals/:id/approve`, `POST /api/approvals/:id/reject`, `POST /api/approvals/:id/request-clarification`
- **Policies:** `GET /api/policies`, `POST /api/policies/evaluate`, `POST /api/policies`, `PUT /api/policies/:id`, `PATCH /api/policies/:id/toggle`
- **Notifications:** `GET /api/notifications`, `GET /api/notifications/unread-count`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`
- **Analytics & Audit:** `GET /api/analytics/bottlenecks`, `GET /api/analytics/department-performance`, `GET /api/analytics/request-statistics`, `GET /api/audit/logs`, `GET /api/audit/request/:requestId`
- **Directory:** `GET /api/users`, `GET /api/users/roles`, `POST /api/users`, `PUT /api/users/:id`, `GET /api/departments`, `PUT /api/departments/:id`

---

## 7. Phase 17 Acceptance Scenario (₹60,000 Laptop Purchase)

1. Sign in as **Rahul Sharma** (`rahul.sharma@nexora.tech` / `Demo@123`).
2. Go to **Create Request** and enter: `"I need a laptop for software development work. The estimated budget is ₹60,000."` -> Click **Analyse with AI** -> **Submit & Launch Workflow**.
3. Sign in as **Reporting Manager** (`manager@flowpilot.demo`) -> Approve in **Approvals**.
4. Sign in as **IT Department** (`it@flowpilot.demo`) -> Complete technical verification in **Overview / Department Tasks**.
5. Sign in as **Procurement** (`procurement@flowpilot.demo`) -> Complete vendor verification.
6. Sign in as **Finance** (`finance@flowpilot.demo`) -> Approve ₹60,000 budget (> ₹10,000 threshold).
7. Sign in as **Management** (`management@flowpilot.demo`) -> Approve high-value authorisation (> ₹50,000 threshold).
8. Sign in as **Procurement** (`procurement@flowpilot.demo`) -> Click **Simulate Quote & PO** and **Confirm Completion**.
9. Sign back in as **Rahul Sharma** -> See **Completed** status, completion notification, full 6-step timeline, and immutable audit trail!

---

## 8. Troubleshooting

- **`ER_ACCESS_DENIED_ERROR` during `npm run seed`:** Verify `DB_USER` and `DB_PASSWORD` in `backend/.env` match your local MySQL Server credentials.
- **CORS / Network errors in browser:** Ensure backend is running on port `5000` and `CLIENT_ORIGIN` in `backend/.env` matches your Vite URL (`http://localhost:5173`).
- **401 Unauthorized after server restart or seed:** Sign out and sign back in to obtain a fresh JWT for the newly seeded user IDs.

---

## 9. Cloud Deployment (Render Backend + Vercel Frontend)

### Step 1: Provision Managed MySQL
Create a MySQL 8.0+ database (for example on Aiven, TiDB Cloud, or Railway) and note `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.

### Step 2: Deploy Backend to Render
Use [render.yaml](render.yaml) (Render Blueprint) or create a Web Service manually:
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `CLIENT_ORIGIN=https://<your-vercel-domain>.vercel.app` (comma-separated origins supported; optionally set `ALLOW_VERCEL_PREVIEWS=true`)
  - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
  - `DB_SSL=true` and `DB_SSL_REJECT_UNAUTHORIZED=false` (if your MySQL host uses self-signed TLS; or set `DB_SSL_CA` with the provider CA certificate)
  - `JWT_SECRET` (strong random secret), `JWT_EXPIRES_IN=12h`
  - `AI_PROVIDER=mock` (or configure an external provider key)

Once deployed, run `npm run seed` once against the cloud database (from Render Shell or locally with cloud `DB_*` env vars) to create tables and load the Meridian dataset.

### Step 3: Deploy Frontend to Vercel
Import the repository in Vercel with Root Directory `.` (configured with [vercel.json](vercel.json) SPA rewrites):
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`
  - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
