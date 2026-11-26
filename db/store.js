const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const config = require("../config/env");

/**
 * Generates a 24-character hexadecimal ID matching MongoDB ObjectId format.
 * @returns {string}
 */
function generateId() {
  return crypto.randomBytes(12).toString("hex");
}

/**
 * Lightweight JSON-file collection with serialized writes to prevent race conditions.
 */
class JsonCollection {
  constructor(filePath) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
  }

  async ensureFile() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await fs.access(this.filePath);
    } catch {
      await fs.writeFile(this.filePath, "[]", "utf8");
    }
  }

  async readAll() {
    await this.ensureFile();
    const raw = await fs.readFile(this.filePath, "utf8");
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  writeAll(records) {
    const task = this.writeQueue.then(async () => {
      await this.ensureFile();
      const tempPath = `${this.filePath}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(records, null, 2), "utf8");
      await fs.rename(tempPath, this.filePath);
    });
    this.writeQueue = task.catch(() => {});
    return task;
  }
}

const usersCol = new JsonCollection(path.join(config.dataDir, "users.json"));
const notesCol = new JsonCollection(path.join(config.dataDir, "notes.json"));
const messagesCol = new JsonCollection(path.join(config.dataDir, "messages.json"));

// --- User Operations ---

async function findUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  const users = await usersCol.readAll();
  return users.find((u) => u.email.toLowerCase() === normalized) || null;
}

async function findUserByUsername(username) {
  const normalized = username.trim().toLowerCase();
  const users = await usersCol.readAll();
  return users.find((u) => u.username.toLowerCase() === normalized) || null;
}

async function findUserById(id) {
  const users = await usersCol.readAll();
  return users.find((u) => u._id === id) || null;
}

async function findAllUsers() {
  const users = await usersCol.readAll();
  return users.map(({ passwordHash, ...safeUser }) => safeUser);
}

async function createUser({ username, email, passwordHash, role = "user" }) {
  const users = await usersCol.readAll();
  const now = new Date().toISOString();
  const user = {
    _id: generateId(),
    username: username.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role,
    createdAt: now,
    updatedAt: now,
  };
  users.push(user);
  await usersCol.writeAll(users);
  return user;
}

// --- Note Operations ---

async function findNotesByOwner(ownerId) {
  const notes = await notesCol.readAll();
  return notes.filter((n) => n.owner === ownerId);
}

async function findAllNotes() {
  return notesCol.readAll();
}

async function findNoteById(id) {
  const notes = await notesCol.readAll();
  return notes.find((n) => n._id === id) || null;
}

async function createNote({ title, content, owner }) {
  const notes = await notesCol.readAll();
  const now = new Date().toISOString();
  const note = {
    _id: generateId(),
    title: title.trim(),
    content: content.trim(),
    owner,
    createdAt: now,
    updatedAt: now,
  };
  notes.push(note);
  await notesCol.writeAll(notes);
  return note;
}

async function updateNote(id, { title, content }) {
  const notes = await notesCol.readAll();
  const index = notes.findIndex((n) => n._id === id);
  if (index === -1) return null;

  const existing = notes[index];
  const updated = {
    ...existing,
    title: title !== undefined ? title.trim() : existing.title,
    content: content !== undefined ? content.trim() : existing.content,
    updatedAt: new Date().toISOString(),
  };
  notes[index] = updated;
  await notesCol.writeAll(notes);
  return updated;
}

async function deleteNote(id) {
  const notes = await notesCol.readAll();
  const index = notes.findIndex((n) => n._id === id);
  if (index === -1) return null;

  const [removed] = notes.splice(index, 1);
  await notesCol.writeAll(notes);
  return removed;
}

// --- Chat Message Operations ---

async function saveMessage({ room, username, userId, message }) {
  const messages = await messagesCol.readAll();
  const entry = {
    _id: generateId(),
    room: room.trim(),
    username,
    userId: userId || null,
    message,
    timestamp: new Date().toISOString(),
  };
  messages.push(entry);
  // Keep recent 500 messages to prevent unbounded growth in lab usage
  const trimmed = messages.length > 500 ? messages.slice(-500) : messages;
  await messagesCol.writeAll(trimmed);
  return entry;
}

async function getMessagesByRoom(room, limit = 50) {
  const messages = await messagesCol.readAll();
  return messages.filter((m) => m.room === room).slice(-limit);
}

module.exports = {
  generateId,
  findUserByEmail,
  findUserByUsername,
  findUserById,
  findAllUsers,
  createUser,
  findNotesByOwner,
  findAllNotes,
  findNoteById,
  createNote,
  updateNote,
  deleteNote,
  saveMessage,
  getMessagesByRoom,
};
