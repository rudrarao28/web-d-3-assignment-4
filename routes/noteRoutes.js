const express = require("express");
const store = require("../db/store");
const { authenticateToken, authorizeRoles } = require("../middleware/auth");
const { appEmitter, EVENTS } = require("../events/appEmitter");

const router = express.Router();

// All note routes require a valid JWT
router.use(authenticateToken);

function canAccessNote(note, user) {
  return note.owner === user.id || user.role === "admin";
}

/**
 * POST /api/notes
 * Creates a new personal note for the authenticated user.
 */
router.post("/", async (req, res, next) => {
  try {
    const { title, content } = req.body || {};

    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Note title is required" });
    }
    if (!content || typeof content !== "string" || !content.trim()) {
      return res.status(400).json({ message: "Note content is required" });
    }

    const note = await store.createNote({
      title,
      content,
      owner: req.user.id,
    });

    appEmitter.emit(EVENTS.NOTE_CREATED, note);
    return res.status(201).json(note);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/notes
 * Lists all notes owned by the authenticated user.
 */
router.get("/", async (req, res, next) => {
  try {
    const notes = await store.findNotesByOwner(req.user.id);
    return res.status(200).json(notes);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/notes/all
 * Admin-only RBAC endpoint returning all notes across all users.
 */
router.get("/all", authorizeRoles("admin"), async (req, res, next) => {
  try {
    const notes = await store.findAllNotes();
    return res.status(200).json(notes);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/notes/:id
 * Retrieves a single note if owned by the user or accessed by an admin.
 */
router.get("/:id", async (req, res, next) => {
  try {
    const note = await store.findNoteById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: "Forbidden: you do not own this note" });
    }
    return res.status(200).json(note);
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /api/notes/:id
 * Updates an existing note if owned by the user or modified by an admin.
 */
router.put("/:id", async (req, res, next) => {
  try {
    const note = await store.findNoteById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: "Forbidden: you do not own this note" });
    }

    const { title, content } = req.body || {};
    const hasTitle = title !== undefined;
    const hasContent = content !== undefined;

    if (!hasTitle && !hasContent) {
      return res.status(400).json({ message: "Provide title or content to update" });
    }
    if (hasTitle && (typeof title !== "string" || !title.trim())) {
      return res.status(400).json({ message: "Title must be a non-empty string" });
    }
    if (hasContent && (typeof content !== "string" || !content.trim())) {
      return res.status(400).json({ message: "Content must be a non-empty string" });
    }

    const updated = await store.updateNote(req.params.id, { title, content });
    appEmitter.emit(EVENTS.NOTE_UPDATED, { ...updated, actorId: req.user.id });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/notes/:id
 * Deletes a note if owned by the user or deleted by an admin.
 */
router.delete("/:id", async (req, res, next) => {
  try {
    const note = await store.findNoteById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: "Forbidden: you do not own this note" });
    }

    const removed = await store.deleteNote(req.params.id);
    appEmitter.emit(EVENTS.NOTE_DELETED, { _id: removed._id, actorId: req.user.id });

    return res.status(200).json({
      message: "Note deleted",
      id: removed._id,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
