const EventEmitter = require("events");

const EVENTS = {
  USER_REGISTERED: "user:registered",
  USER_LOGGED_IN: "user:loggedIn",
  NOTE_CREATED: "note:created",
  NOTE_UPDATED: "note:updated",
  NOTE_DELETED: "note:deleted",
  CHAT_MESSAGE: "chat:message",
  AUTH_DENIED: "auth:denied",
};

/**
 * Application-wide EventEmitter for decoupling domain actions from logging/notifications.
 */
class PlatformEmitter extends EventEmitter {
  constructor() {
    super();
    this.recentLogs = [];
    this.registerListeners();
  }

  recordLog(type, detail) {
    const entry = {
      type,
      detail,
      timestamp: new Date().toISOString(),
    };
    this.recentLogs.push(entry);
    if (this.recentLogs.length > 100) {
      this.recentLogs.shift();
    }
  }

  registerListeners() {
    this.on(EVENTS.USER_REGISTERED, ({ id, username, email, role }) => {
      const msg = `User registered: ${username} (${email}) [role=${role}, id=${id}]`;
      console.log(`[event] ${EVENTS.USER_REGISTERED} -> ${msg}`);
      this.recordLog(EVENTS.USER_REGISTERED, msg);
    });

    this.on(EVENTS.USER_LOGGED_IN, ({ id, username, email, role }) => {
      const msg = `User logged in: ${username} (${email}) [role=${role}, id=${id}]`;
      console.log(`[event] ${EVENTS.USER_LOGGED_IN} -> ${msg}`);
      this.recordLog(EVENTS.USER_LOGGED_IN, msg);
    });

    this.on(EVENTS.NOTE_CREATED, ({ _id, title, owner }) => {
      const msg = `Note created: "${title}" [id=${_id}, owner=${owner}]`;
      console.log(`[event] ${EVENTS.NOTE_CREATED} -> ${msg}`);
      this.recordLog(EVENTS.NOTE_CREATED, msg);
    });

    this.on(EVENTS.NOTE_UPDATED, ({ _id, title, actorId }) => {
      const msg = `Note updated: "${title}" [id=${_id}, by=${actorId}]`;
      console.log(`[event] ${EVENTS.NOTE_UPDATED} -> ${msg}`);
      this.recordLog(EVENTS.NOTE_UPDATED, msg);
    });

    this.on(EVENTS.NOTE_DELETED, ({ _id, actorId }) => {
      const msg = `Note deleted: [id=${_id}, by=${actorId}]`;
      console.log(`[event] ${EVENTS.NOTE_DELETED} -> ${msg}`);
      this.recordLog(EVENTS.NOTE_DELETED, msg);
    });

    this.on(EVENTS.CHAT_MESSAGE, ({ room, username, message }) => {
      const msg = `[${room}] ${username}: ${message}`;
      this.recordLog(EVENTS.CHAT_MESSAGE, msg);
    });

    this.on(EVENTS.AUTH_DENIED, ({ path, reason }) => {
      const msg = `Access denied on ${path}: ${reason}`;
      console.warn(`[event] ${EVENTS.AUTH_DENIED} -> ${msg}`);
      this.recordLog(EVENTS.AUTH_DENIED, msg);
    });
  }
}

const appEmitter = new PlatformEmitter();

module.exports = {
  appEmitter,
  EVENTS,
};
