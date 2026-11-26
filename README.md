name:Rudra Pratap Singh
roll no:2501730451



# Lab 4: Secure Connect and Communication Platform

A secure Node.js + Express backend with JWT authentication, bcrypt password hashing, Role-Based Access Control (RBAC), a protected Notes CRUD API, Node.js `EventEmitter` domain events, `dotenv` configuration, and real-time room chat powered by `Socket.IO`.

## Tech Stack (Strictly Assignment-Allowed)
- **Runtime**: Node.js
- **Framework**: Express.js (`express`)
- **Authentication**: JWT (`jsonwebtoken`) + Password Hashing (`bcrypt`)
- **Environment Config**: `dotenv`
- **Real-Time Communication**: `socket.io`
- **Persistence**: File-based JSON datastore (`db/store.js`) using Node.js `fs/promises`

## Setup & Running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` (already preconfigured for local development):
   ```env
   PORT=5000
   JWT_SECRET=secure_connect_lab4_jwt_secret_key_2026
   JWT_EXPIRES_IN=1d
   BCRYPT_SALT_ROUNDS=10
   DATA_DIR=./data
   ```
3. Start the server:
   ```bash
   npm start
   ```
   Open http://localhost:5000 in your browser for the interactive UI, or test endpoints with Postman/curl.
4. Run automated verification tests:
   ```bash
   npm test
   ```

## API Endpoints

### Authentication (`/api/auth`)
- `POST /api/auth/signup` — Register user (`username`, `email`, `password`, optional `role`: `user` | `admin`)
- `POST /api/auth/login` — Authenticate user, sets `token` HTTP-only cookie and returns `{ message, token }`
- `POST /api/auth/logout` — Clears `token` cookie
- `GET /api/auth/me` — Get current user profile (Protected)

### Protected & RBAC (`/api`)
- `GET /api/protected` — Accessible to any authenticated user
- `GET /api/admin/dashboard` — Admin-only RBAC route (`role: "admin"`)
- `GET /api/admin/users` — Admin-only list of users (`role: "admin"`)
- `GET /api/events/logs` — Recent `EventEmitter` audit logs (Protected)

### Notes CRUD (`/api/notes`, Protected)
- `POST /api/notes` — Create a note (`title`, `content`)
- `GET /api/notes` — List notes owned by authenticated user
- `GET /api/notes/all` — List all notes (Admin-only RBAC)
- `GET /api/notes/:id` — Get single note (Owner or Admin)
- `PUT /api/notes/:id` — Update note (Owner or Admin)
- `DELETE /api/notes/:id` — Delete note (Owner or Admin)

### Socket.IO Events
- Handshake authenticates JWT from `auth.token`, `Authorization` header, or `token` cookie.
- `joinRoom` (`room`) — Join a chat room (e.g. `"general"`) and receive `roomHistory`
- `chatMessage` (`{ room, message }`) — Broadcast message to room members and log `[room] username: message`
