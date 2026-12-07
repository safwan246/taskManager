# Multi-Role Task Management System (MERN)

A full-stack task management application built with MongoDB, Express.js, React (Vite), Node.js, Tailwind CSS, Socket.io, and Nodemailer.

## Features

- **JWT Authentication & Role-Based Access**: Register and log in with `Admin`, `Manager`, or `User` roles. User state is verified via `/api/auth/me` (without client-side `jwt-decode`).
- **Protected Routes**: Both backend middleware (`protect`, `authorizeRoles`) and frontend routes (`ProtectedRoute`, including `/admin/users` for Admins) enforce role-based access.
- **Role Permissions**:
  - **Admin**: View and manage all users (update roles, delete users), view/create/edit/delete/assign any task.
  - **Manager**: View tasks, create tasks, assign tasks to Users or Managers, edit/delete tasks they created, and track/update progress.
  - **User**: View tasks assigned to or created by them, create personal tasks, edit/delete their own tasks, and update task progress.
- **Task Board & Drag-and-Drop**: Switch between a 3-column Kanban board (`Pending`, `In Progress`, `Completed`) with drag-and-drop status updates and a paginated list view.
- **Filtering & Pagination**: Server-side pagination and filtering by search text, status, priority (`Low`, `Medium`, `High`), assignee, and sort order (`createdAt`, `updatedAt`, `dueDate`).
- **Real-Time Updates**: Socket.io connections authenticate with JWT (`io.use`) and use role/user rooms to push task creation, updates, and deletions live.
- **Email Notifications**: Nodemailer sends email notifications when a task is assigned or updated (uses configured SMTP, or falls back to an Ethereal preview URL in local development).
- **Responsive UI & Dark Mode**: Built with Tailwind CSS with mobile-friendly controls and a light/dark theme toggle.

## Project Structure (MVC)

```
novox/
├── backend/
│   ├── config/          # MongoDB connection and Nodemailer transporter
│   ├── controllers/     # Request handlers (auth, tasks, users)
│   ├── middleware/      # JWT verification and role guard
│   ├── models/          # Mongoose schemas (User, Task) with timestamps
│   ├── routes/          # Express route definitions
│   └── server.js        # Express + HTTP + Socket.io entry point
└── frontend/
    └── src/
        ├── api/         # Axios instance with auth header interceptor
        ├── components/  # Navbar, ProtectedRoute, TaskBoard, TaskCard, TaskModal, UsersPanel
        ├── context/     # AuthContext
        └── pages/       # Login, Register, Dashboard, AdminUsers
```

## Local Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Update `backend/.env` with your MongoDB URI, JWT secret, and SMTP credentials:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/taskmanager
JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
EMAIL_FROM=your_email@gmail.com
```

Start the backend server:

```bash
npm run dev
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

## API Documentation

Base URL: `/api`

Protected routes require `Authorization: Bearer <token>`.

### Auth

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register a new user (`name`, `email`, `password`, `role`) |
| POST | `/api/auth/login` | Public | Authenticate user and return JWT |
| GET | `/api/auth/me` | Protected | Return currently authenticated user |

### Tasks

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/tasks` | Protected | List tasks with pagination & filters (`page`, `limit`, `status`, `priority`, `assignedTo`, `search`, `sortBy`, `order`) |
| POST | `/api/tasks` | Protected | Create a new task and notify assignee via email & Socket.io |
| PUT | `/api/tasks/:id` | Admin / Creator | Update task details |
| PATCH | `/api/tasks/:id/status` | Protected | Update task status (`Pending`, `In Progress`, `Completed`) |
| DELETE | `/api/tasks/:id` | Admin / Creator | Delete a task |

### Users

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/api/users` | Admin | Paginated list of users (`page`, `limit`, `role`, `search`) |
| GET | `/api/users/assignable` | Protected | List users allowed for task assignment based on caller role |
| PATCH | `/api/users/:id/role` | Admin | Update a user's role |
| DELETE | `/api/users/:id` | Admin | Delete a user account |

## Deployment

- **Backend (Render)**:
  - Root Directory: `backend`
  - Build Command: `npm install`
  - Start Command: `npm start`
  - Environment Variables: `MONGO_URI` (MongoDB Atlas), `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), `SMTP_*`
- **Frontend (Vercel)**:
  - Root Directory: `frontend`
  - Build Command: `npm run build`
  - Output Directory: `dist`
  - Environment Variable: `VITE_API_URL` (your Render backend URL)
