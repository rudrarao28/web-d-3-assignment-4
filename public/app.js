const state = {
  token: localStorage.getItem("sc_token") || "",
  user: null,
  socket: null,
  currentRoom: "general",
};

const el = {
  sessionStatus: document.getElementById("sessionStatus"),
  logoutBtn: document.getElementById("logoutBtn"),
  tabs: document.querySelectorAll(".tab"),
  loginForm: document.getElementById("loginForm"),
  signupForm: document.getElementById("signupForm"),
  authFeedback: document.getElementById("authFeedback"),
  rbacOutput: document.getElementById("rbacOutput"),
  testProtectedBtn: document.getElementById("testProtectedBtn"),
  testAdminBtn: document.getElementById("testAdminBtn"),
  noteForm: document.getElementById("noteForm"),
  editNoteId: document.getElementById("editNoteId"),
  noteTitle: document.getElementById("noteTitle"),
  noteContent: document.getElementById("noteContent"),
  saveNoteBtn: document.getElementById("saveNoteBtn"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),
  refreshNotesBtn: document.getElementById("refreshNotesBtn"),
  notesList: document.getElementById("notesList"),
  socketBadge: document.getElementById("socketBadge"),
  roomInput: document.getElementById("roomInput"),
  joinRoomBtn: document.getElementById("joinRoomBtn"),
  chatMessages: document.getElementById("chatMessages"),
  chatForm: document.getElementById("chatForm"),
  chatInput: document.getElementById("chatInput"),
};

function setFeedback(msg, isError = false) {
  el.authFeedback.textContent = msg;
  el.authFeedback.className = `feedback ${isError ? "err" : "ok"}`;
}

async function apiFetch(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers, credentials: "include" });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// Tabs switching
el.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    el.tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    const target = tab.dataset.tab;
    el.loginForm.classList.toggle("hidden", target !== "login");
    el.signupForm.classList.toggle("hidden", target !== "signup");
    setFeedback("");
  });
});

// Signup
el.signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    username: document.getElementById("signupUsername").value.trim(),
    email: document.getElementById("signupEmail").value.trim(),
    password: document.getElementById("signupPassword").value,
    role: document.getElementById("signupRole").value,
  };
  const { ok, data } = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!ok) {
    setFeedback(data.message || "Signup failed", true);
    return;
  }
  setFeedback(`Registered "${data.username}". You can now log in.`);
  el.signupForm.reset();
});

// Login
el.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    email: document.getElementById("loginEmail").value.trim(),
    password: document.getElementById("loginPassword").value,
  };
  const { ok, data } = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!ok) {
    setFeedback(data.message || "Login failed", true);
    return;
  }
  state.token = data.token;
  localStorage.setItem("sc_token", state.token);
  setFeedback("Login successful!");
  await syncSession();
});

// Logout
el.logoutBtn.addEventListener("click", async () => {
  await apiFetch("/api/auth/logout", { method: "POST" });
  state.token = "";
  state.user = null;
  localStorage.removeItem("sc_token");
  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }
  updateSessionUI();
  el.notesList.innerHTML = '<p class="muted">Log in to create and view your personal notes.</p>';
  el.chatMessages.innerHTML = '<p class="muted">Authenticate to connect to real-time chat.</p>';
});

async function syncSession() {
  if (!state.token) {
    updateSessionUI();
    return;
  }
  const { ok, data } = await apiFetch("/api/auth/me");
  if (!ok) {
    state.token = "";
    state.user = null;
    localStorage.removeItem("sc_token");
    updateSessionUI();
    return;
  }
  state.user = data;
  updateSessionUI();
  await loadNotes();
  connectSocket();
}

function updateSessionUI() {
  if (state.user) {
    el.sessionStatus.textContent = `${state.user.username} (${state.user.role})`;
    el.logoutBtn.classList.remove("hidden");
  } else {
    el.sessionStatus.textContent = "Not authenticated";
    el.logoutBtn.classList.add("hidden");
    el.socketBadge.textContent = "Disconnected";
    el.socketBadge.className = "pill pill-off";
  }
}

// RBAC & Protected endpoints
el.testProtectedBtn.addEventListener("click", async () => {
  const res = await apiFetch("/api/protected");
  el.rbacOutput.textContent = `Status: ${res.status}\n${JSON.stringify(res.data, null, 2)}`;
});

el.testAdminBtn.addEventListener("click", async () => {
  const res = await apiFetch("/api/admin/dashboard");
  el.rbacOutput.textContent = `Status: ${res.status}\n${JSON.stringify(res.data, null, 2)}`;
});

// Notes CRUD
async function loadNotes() {
  const { ok, data } = await apiFetch("/api/notes");
  if (!ok) {
    el.notesList.innerHTML = `<p class="muted">${escapeHtml(data.message || "Unable to load notes")}</p>`;
    return;
  }
  if (!data.length) {
    el.notesList.innerHTML = '<p class="muted">No notes yet. Create one above!</p>';
    return;
  }
  el.notesList.innerHTML = "";
  for (const note of data) {
    const item = document.createElement("div");
    item.className = "note-item";
    item.innerHTML = `
      <h4>${escapeHtml(note.title)}</h4>
      <p>${escapeHtml(note.content)}</p>
      <div class="note-meta">
        <span>Updated ${new Date(note.updatedAt).toLocaleTimeString()}</span>
        <div class="btn-row">
          <button class="btn btn-secondary btn-edit" type="button">Edit</button>
          <button class="btn btn-danger btn-del" type="button">Delete</button>
        </div>
      </div>
    `;
    item.querySelector(".btn-edit").addEventListener("click", () => {
      el.editNoteId.value = note._id;
      el.noteTitle.value = note.title;
      el.noteContent.value = note.content;
      el.saveNoteBtn.textContent = "Update Note";
      el.cancelEditBtn.classList.remove("hidden");
    });
    item.querySelector(".btn-del").addEventListener("click", async () => {
      await apiFetch(`/api/notes/${note._id}`, { method: "DELETE" });
      await loadNotes();
    });
    el.notesList.appendChild(item);
  }
}

el.cancelEditBtn.addEventListener("click", () => {
  el.editNoteId.value = "";
  el.noteForm.reset();
  el.saveNoteBtn.textContent = "Add Note";
  el.cancelEditBtn.classList.add("hidden");
});

el.noteForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = el.editNoteId.value;
  const payload = {
    title: el.noteTitle.value.trim(),
    content: el.noteContent.value.trim(),
  };

  if (id) {
    await apiFetch(`/api/notes/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  } else {
    await apiFetch("/api/notes", { method: "POST", body: JSON.stringify(payload) });
  }

  el.editNoteId.value = "";
  el.noteForm.reset();
  el.saveNoteBtn.textContent = "Add Note";
  el.cancelEditBtn.classList.add("hidden");
  await loadNotes();
});

el.refreshNotesBtn.addEventListener("click", loadNotes);

// Socket.IO Chat
function appendChatMessage(html, isSystem = false) {
  const p = document.createElement("div");
  p.className = `chat-msg ${isSystem ? "system" : ""}`;
  p.innerHTML = html;
  el.chatMessages.appendChild(p);
  el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
}

function connectSocket() {
  if (state.socket) {
    state.socket.disconnect();
  }
  state.socket = io({ auth: { token: state.token } });

  state.socket.on("connect", () => {
    el.socketBadge.textContent = `Connected (${state.currentRoom})`;
    el.socketBadge.className = "pill pill-on";
    state.socket.emit("joinRoom", state.currentRoom);
  });

  state.socket.on("disconnect", () => {
    el.socketBadge.textContent = "Disconnected";
    el.socketBadge.className = "pill pill-off";
  });

  state.socket.on("roomHistory", ({ room, messages }) => {
    el.chatMessages.innerHTML = "";
    appendChatMessage(`Joined room #${escapeHtml(room)}`, true);
    for (const m of messages) {
      appendChatMessage(
        `<span class="sender">${escapeHtml(m.username)}:</span> ${escapeHtml(m.message)}`
      );
    }
  });

  state.socket.on("systemMessage", (data) => {
    appendChatMessage(escapeHtml(data.message), true);
  });

  state.socket.on("chatMessage", (entry) => {
    appendChatMessage(
      `<span class="sender">${escapeHtml(entry.username)}:</span> ${escapeHtml(entry.message)}`
    );
  });

  state.socket.on("connect_error", (err) => {
    appendChatMessage(`Socket error: ${escapeHtml(err.message)}`, true);
  });
}

el.joinRoomBtn.addEventListener("click", () => {
  const room = el.roomInput.value.trim() || "general";
  state.currentRoom = room;
  if (state.socket && state.socket.connected) {
    state.socket.emit("joinRoom", room);
    el.socketBadge.textContent = `Connected (${room})`;
  }
});

el.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const message = el.chatInput.value.trim();
  if (!message || !state.socket || !state.socket.connected) return;
  state.socket.emit("chatMessage", { room: state.currentRoom, message });
  el.chatInput.value = "";
});

syncSession();
