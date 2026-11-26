const assert = require("assert");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

async function runTests() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sc-lab4-test-"));
  process.env.DATA_DIR = tempDir;
  process.env.JWT_SECRET = "test_secret_key_for_lab4";

  const { createApp } = require("../server");
  const { server, io } = createApp();

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log("1. Testing Signup...");
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "victor",
        email: "victor@example.com",
        password: "123456",
      }),
    });
    assert.strictEqual(signupRes.status, 201);
    const signupData = await signupRes.json();
    assert.strictEqual(signupData.message, "User registered");
    assert.match(signupData.id, /^[a-f0-9]{24}$/);
    assert.strictEqual(signupData.username, "victor");
    assert.strictEqual(signupData.email, "victor@example.com");

    // Duplicate email rejected
    const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "victor2",
        email: "victor@example.com",
        password: "123456",
      }),
    });
    assert.strictEqual(dupRes.status, 409);

    console.log("2. Testing Login (JSON token + HTTP Cookie)...");
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "victor@example.com", password: "wrong" }),
    });
    assert.strictEqual(badLogin.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "victor@example.com", password: "123456" }),
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.strictEqual(loginData.message, "Login successful");
    assert.ok(loginData.token && loginData.token.split(".").length === 3);
    const setCookie = loginRes.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes("token="), "Login should set token cookie");
    const token = loginData.token;

    console.log("3. Testing Protected Route (Unauthenticated -> 403)...");
    const unauthNotes = await fetch(`${baseUrl}/api/notes`);
    assert.strictEqual(unauthNotes.status, 403);
    const unauthData = await unauthNotes.json();
    assert.deepStrictEqual(unauthData, { message: "No token provided" });

    // Cookie auth works
    const cookieAuthRes = await fetch(`${baseUrl}/api/protected`, {
      headers: { Cookie: `token=${token}` },
    });
    assert.strictEqual(cookieAuthRes.status, 200);

    console.log("4. Testing Notes CRUD...");
    const createNoteRes = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: "My First Note",
        content: "This is my first note of web dev -III",
      }),
    });
    assert.strictEqual(createNoteRes.status, 201);
    const note1 = await createNoteRes.json();
    assert.match(note1._id, /^[a-f0-9]{24}$/);
    assert.strictEqual(note1.title, "My First Note");
    assert.strictEqual(note1.owner, signupData.id);
    assert.ok(note1.createdAt && note1.updatedAt);

    const listRes = await fetch(`${baseUrl}/api/notes`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(listRes.status, 200);
    const listData = await listRes.json();
    assert.strictEqual(listData.length, 1);

    const updateRes = await fetch(`${baseUrl}/api/notes/${note1._id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: "Updated Note" }),
    });
    assert.strictEqual(updateRes.status, 200);
    const updatedNote = await updateRes.json();
    assert.strictEqual(updatedNote.title, "Updated Note");

    console.log("5. Testing RBAC & Ownership Isolation...");
    const rbacDenied = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(rbacDenied.status, 403);

    // Register second user with admin role
    await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "aditi",
        email: "aditi@example.com",
        password: "password123",
        role: "admin",
      }),
    });
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "aditi@example.com", password: "password123" }),
    });
    const { token: adminToken } = await adminLoginRes.json();

    const rbacAllowed = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(rbacAllowed.status, 200);
    const dash = await rbacAllowed.json();
    assert.strictEqual(dash.stats.totalUsers, 2);
    assert.strictEqual(dash.stats.totalNotes, 1);

    // Delete note
    const delRes = await fetch(`${baseUrl}/api/notes/${note1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(delRes.status, 200);

    console.log("6. Testing EventEmitter Logs...");
    const logsRes = await fetch(`${baseUrl}/api/events/logs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const logs = await logsRes.json();
    const types = new Set(logs.map((l) => l.type));
    assert.ok(types.has("user:registered"));
    assert.ok(types.has("user:loggedIn"));
    assert.ok(types.has("note:created"));
    assert.ok(types.has("note:updated"));
    assert.ok(types.has("note:deleted"));
    assert.ok(types.has("auth:denied"));

    console.log("7. Testing Socket.IO Real-Time Chat...");
    await verifySocketChat(port, token, adminToken);

    console.log("\nALL TESTS PASSED SUCCESSFULLY!");
  } finally {
    await new Promise((resolve) => io.close(resolve));
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

/**
 * Tests Socket.IO v4 over raw WebSocket (Engine.IO v4) using Node's built-in WebSocket.
 */
async function connectSocketIO(port, token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Socket timeout")), 5000);
    ws.addEventListener("message", (event) => {
      const msg = String(event.data);
      if (msg.startsWith("0")) {
        // Engine.IO OPEN -> send Socket.IO CONNECT with auth token
        ws.send(`40${JSON.stringify({ token })}`);
      } else if (msg === "2") {
        ws.send("3"); // pong
      } else if (msg.startsWith("40")) {
        clearTimeout(timeout);
        resolve(ws);
      } else if (msg.startsWith("44")) {
        clearTimeout(timeout);
        reject(new Error(msg));
      }
    });
    ws.addEventListener("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function verifySocketChat(port, token1, token2) {
  // Verify unauthenticated socket is rejected
  let rejected = false;
  try {
    await connectSocketIO(port, "");
  } catch {
    rejected = true;
  }
  assert.ok(rejected, "Socket.IO should reject connection without JWT");

  const ws1 = await connectSocketIO(port, token1);
  const ws2 = await connectSocketIO(port, token2);

  try {
    ws1.send(`42${JSON.stringify(["joinRoom", "general"])}`);
    ws2.send(`42${JSON.stringify(["joinRoom", "general"])}`);

    const received = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Did not receive chatMessage")), 5000);
      ws2.addEventListener("message", (event) => {
        const raw = String(event.data);
        if (raw.startsWith("42")) {
          const [eventName, data] = JSON.parse(raw.slice(2));
          if (eventName === "chatMessage" && data.message === "Hello from real-time test!") {
            clearTimeout(timer);
            resolve(data);
          }
        }
      });
    });

    // Small delay to ensure both clients joined room
    await new Promise((r) => setTimeout(r, 100));
    ws1.send(`42${JSON.stringify(["chatMessage", { room: "general", message: "Hello from real-time test!" }])}`);

    const chatEntry = await received;
    assert.strictEqual(chatEntry.room, "general");
    assert.strictEqual(chatEntry.username, "victor");
    assert.strictEqual(chatEntry.message, "Hello from real-time test!");
  } finally {
    ws1.close();
    ws2.close();
  }
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
