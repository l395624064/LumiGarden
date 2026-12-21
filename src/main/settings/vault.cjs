'use strict';

const fs = require('node:fs');
const { randomBytes, createCipheriv, createDecipheriv, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);

const format = 'magnet-hunter-favorites-encrypted';
const version = 1;
// Cost parameters are pinned by the file version, never taken from untrusted JSON.
const kdf = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const defaultHours = 5;
const duration = hours => Math.round(hours * 3600000);
const validHours = hours => Number.isFinite(hours) && hours >= 0.25 && hours <= 168;
const damaged = () => Error('个人影片库密文损坏，已保留原文件');
const locked = () => Error('个人影片库已锁定，请重新解锁');
const isEnvelope = value => value?.format === format;
const encode = bytes => bytes.toString('base64');

function decode(value, size) {
  if (typeof value !== 'string' || !value || value.length % 4) throw damaged();
  const bytes = Buffer.from(value, 'base64');
  if ((size && bytes.length !== size) || encode(bytes) !== value) throw damaged();
  return bytes;
}

// Fixed field order keeps authentication independent of JSON property order.
const header = data => [format, version, data.salt, data.hours];
const body = data => [...header(data), data.wrapped.iv, data.wrapped.tag, data.wrapped.value];
const fingerprint = data => createHash('sha256').update(JSON.stringify(body(data))).digest('hex');

function encrypt(key, bytes, aad) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify(aad)));
  const value = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return { iv: encode(iv), tag: encode(cipher.getAuthTag()), value: encode(value) };
}

function decrypt(key, packet, aad) {
  const cipher = createDecipheriv('aes-256-gcm', key, decode(packet.iv, 12));
  cipher.setAAD(Buffer.from(JSON.stringify(aad)));
  cipher.setAuthTag(decode(packet.tag, 16));
  const part = cipher.update(decode(packet.value));
  try { return Buffer.concat([part, cipher.final()]); }
  finally { part.fill(0); }
}

function readEnvelope(data) {
  if (!isEnvelope(data) || data.version !== version || !validHours(data.hours)) throw damaged();
  decode(data.salt, 16);
  function packet(input, size) {
    decode(input?.iv, 12);
    decode(input.tag, 16);
    decode(input.value, size);
    return { iv: input.iv, tag: input.tag, value: input.value };
  }
  return { format, version, salt: data.salt, hours: data.hours,
    wrapped: packet(data.wrapped, 32), payload: packet(data.payload) };
}

async function passwordKey(password, salt) {
  if (typeof password !== 'string' || !password.isWellFormed() || !password.trim() ||
      password.length > 256 || Array.from(password).length < 8 || Array.from(password).length > 128)
    throw Error('密码需为 8 至 128 个字符，不能全为空格');
  const input = Buffer.from(password);
  try { return await derive(input, decode(salt, 16), 32, kdf); }
  finally { input.fill(0); }
}

async function unwrap(data, password) {
  const derived = await passwordKey(password, data.salt);
  try { return decrypt(derived, data.wrapped, header(data)); }
  catch { throw Error('密码错误或个人影片库密钥已损坏'); }
  finally { derived.fill(0); }
}

function encryptedRows(data, key, rows) {
  if (!Array.isArray(rows)) throw Error('影片库数据格式不正确');
  const bytes = Buffer.from(JSON.stringify(rows));
  try { return { ...data, payload: encrypt(key, bytes, body(data)) }; }
  finally { bytes.fill(0); }
}

function decryptedRows(data, key) {
  let bytes;
  try {
    bytes = decrypt(key, data.payload, body(data));
    const rows = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(rows)) throw damaged();
    return rows;
  } catch { throw damaged(); }
  finally { bytes?.fill(0); }
}

// Only this short-lived OS-encrypted session is stored here. The caller owns
// atomic replacement of the collection itself, including any HTML previews.
function createVault({ safeStorage, sessionFile, now = Date.now } = {}) {
  let data, master, issuedAt = 0, expiresAt = 0, persistent = false, generation = 0;

  async function storage() {
    if (!sessionFile || !safeStorage) return null;
    try {
      if (['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend?.())) return null;
      // Only use the legacy API when the runtime has no async API at all.
      if (safeStorage.isAsyncEncryptionAvailable || safeStorage.encryptStringAsync || safeStorage.decryptStringAsync) {
        if (!await safeStorage.isAsyncEncryptionAvailable() ||
            !safeStorage.encryptStringAsync || !safeStorage.decryptStringAsync) return null;
        return {
          encrypt: value => safeStorage.encryptStringAsync(value),
          decrypt: async bytes => (await safeStorage.decryptStringAsync(bytes)).result,
        };
      }
      if (!safeStorage.isEncryptionAvailable()) return null;
      return {
        encrypt: value => safeStorage.encryptString(value),
        decrypt: bytes => safeStorage.decryptString(bytes),
      };
    } catch { return null; }
  }
  function revoke() {
    if (!sessionFile) return;
    try { fs.unlinkSync(sessionFile); }
    catch (error) {
      if (error.code === 'ENOENT') return;
      // Windows may allow truncating a file held open without delete sharing.
      try { fs.truncateSync(sessionFile, 0); }
      catch { throw Error('无法清除本机解锁会话，请检查文件权限'); }
    }
  }
  function forget() {
    generation++;
    master?.fill(0);
    master = null;
    issuedAt = expiresAt = 0;
    persistent = false;
  }
  function lock() { forget(); revoke(); }
  function status() {
    const time = now();
    if (master && (time < issuedAt || time >= expiresAt)) lock();
    return { enabled: !!data, locked: !!data && !master, hours: data?.hours ?? defaultHours, expiresAt, persistent };
  }
  // Prepare the encrypted token before the synchronous, atomic commit. A
  // discarded change or intervening lock never writes this token to disk.
  async function sessionFor(envelope, key) {
    const backend = await storage();
    const start = now(), end = start + duration(envelope.hours);
    let protectedBytes;
    if (backend) {
      try {
        protectedBytes = await backend.encrypt(JSON.stringify({
          id: fingerprint(envelope), issuedAt: start, expiresAt: end, key: encode(key),
        }));
      } catch { /* No fallback to a plaintext password or key on disk. */ }
    }
    return { start, end, protectedBytes };
  }
  function remember(key, { start, end, protectedBytes }) {
    forget();
    master = key;
    issuedAt = start;
    expiresAt = end;
    if (!Buffer.isBuffer(protectedBytes) || !protectedBytes.length) return;
    const temp = sessionFile + '.' + randomBytes(8).toString('hex') + '.tmp';
    try {
      fs.writeFileSync(temp, protectedBytes, { flag: 'wx', mode: 0o600 });
      fs.renameSync(temp, sessionFile);
      persistent = true;
    } catch {
      try { fs.unlinkSync(temp); } catch {}
    }
  }
  async function open(value) {
    const parsed = readEnvelope(value);
    forget();
    data = parsed;
    if (!sessionFile || !fs.existsSync(sessionFile)) return null;
    const revision = generation;
    let session, key;
    try {
      const backend = await storage();
      if (revision !== generation) return null;
      if (!backend) throw damaged();
      if (fs.statSync(sessionFile).size > 16384) throw damaged();
      const token = await backend.decrypt(fs.readFileSync(sessionFile));
      if (revision !== generation) return null;
      session = JSON.parse(token);
      const time = now();
      if (session.id !== fingerprint(data) || !Number.isSafeInteger(session.issuedAt) ||
          session.expiresAt !== session.issuedAt + duration(data.hours) ||
          time < session.issuedAt || time >= session.expiresAt) throw damaged();
      key = decode(session.key, 32);
    } catch { if (revision === generation) revoke(); return null; }
    try {
      const rows = decryptedRows(data, key);
      master = key;
      issuedAt = session.issuedAt;
      expiresAt = session.expiresAt;
      persistent = true;
      return rows;
    } catch (error) { key.fill(0); revoke(); throw error; }
  }
  async function unlock(password) {
    if (!data) throw Error('个人影片库未启用密码保护');
    const revision = generation;
    const key = await unwrap(data, password);
    try {
      if (revision !== generation) throw locked();
      const rows = decryptedRows(data, key);
      const session = await sessionFor(data, key);
      if (revision !== generation) throw locked();
      revoke();
      remember(key, session);
      return rows;
    } catch (error) { key.fill(0); throw error; }
  }
  function prepare(rows) {
    if (status().locked || !master) throw locked();
    const parent = data;
    const next = encryptedRows(data, master, rows);
    let pending = true;
    return {
      data: next,
      commit() {
        if (!pending || data !== parent) throw Error('影片库保存状态已变化');
        pending = false;
        data = next;
        // Saving an item does not extend the unlock interval.
      },
      discard() { pending = false; },
    };
  }
  function seal(rows) {
    const next = prepare(rows);
    next.commit();
    return next.data;
  }
  async function change(oldPassword, newPassword, hours = defaultHours, rows) {
    if (status().locked) throw locked();
    if (!Array.isArray(rows)) throw Error('影片库数据格式不正确');
    const revision = generation, parent = data;
    const stillValid = () => !status().locked && generation === revision && data === parent;
    if (parent) {
      const current = await unwrap(parent, oldPassword);
      try {
        if (!stillValid() || !timingSafeEqual(current, master)) throw locked();
      } finally { current.fill(0); }
    }
    const enable = newPassword !== '';
    if (!enable && !parent) throw Error('个人影片库未启用密码保护');
    let key, next, session;
    if (enable) {
      if (!validHours(hours)) throw Error('解锁时长需为 0.25 至 168 小时');
      const setup = { format, version, hours, salt: encode(randomBytes(16)) };
      const derived = await passwordKey(newPassword, setup.salt);
      try {
        if (!stillValid()) throw locked();
        key = randomBytes(32);
        setup.wrapped = encrypt(derived, key, header(setup));
        next = encryptedRows(setup, key, rows);
        session = await sessionFor(next, key);
        if (!stillValid()) throw locked();
      } catch (error) { key?.fill(0); throw error; }
      finally { derived.fill(0); }
    }
    let pending = true;
    return {
      data: enable ? next : rows,
      commit({ locked: startLocked = false } = {}) {
        if (!pending || data !== parent) throw Error('影片库保存状态已变化');
        pending = false;
        // A manual lock or expiry during an atomic write must win the race.
        const keepOpen = enable && !startLocked && stillValid();
        data = next;
        forget();
        try {
          revoke();
          if (keepOpen) { remember(key, session); key = null; }
        } finally { key?.fill(0); }
      },
      discard() { pending = false; key?.fill(0); },
    };
  }
  return { open, unlock, seal, prepare, change, status, lock };
}

module.exports = { createVault, isEnvelope };
