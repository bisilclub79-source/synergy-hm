import fs from 'fs';
import path from 'path';
import { getSettings } from './settings';

/**
 * 저장소 추상화 — 설정 > Firebase 에서 'local' | 'firestore' 선택
 *  - local     : data/{collection}.json
 *  - firestore :
 *      1) authMode === 'serviceAccount' → Firebase Admin SDK (보안 규칙과 무관하게 서버 전용 안전 접근)
 *      2) authMode === 'webSdk'         → Firebase Web SDK (firebase-applet-config.json 사용, Firestore 규칙 허용 필요)
 */

export interface Repo<T> {
  list(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  put(id: string, item: T): Promise<void>;
  putMany(items: { id: string; item: T }[]): Promise<void>;
  remove(id: string): Promise<void>;
}

const DATA_DIR = path.join(process.cwd(), 'data');

class LocalRepo<T> implements Repo<T> {
  private cache: Record<string, T> | null = null;
  constructor(private name: string) {}
  private file() { return path.join(DATA_DIR, `${this.name}.json`); }
  private load(): Record<string, T> {
    if (this.cache) return this.cache;
    try { this.cache = JSON.parse(fs.readFileSync(this.file(), 'utf8')); } catch { this.cache = {}; }
    return this.cache!;
  }
  private persist() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(this.file(), JSON.stringify(this.cache, null, 2), 'utf8');
  }
  exists() { return fs.existsSync(this.file()); }
  async list() { return Object.values(this.load()); }
  async get(id: string) { return this.load()[id]; }
  async put(id: string, item: T) { this.load()[id] = item; this.persist(); }
  async putMany(items: { id: string; item: T }[]) { const m = this.load(); items.forEach(({ id, item }) => { m[id] = item; }); this.persist(); }
  async remove(id: string) { delete this.load()[id]; this.persist(); }
}

const cleanData = <T>(item: T): any => JSON.parse(JSON.stringify(item));

// ── 1) Firebase Admin SDK (서비스 계정) ──
let adminFs: { key: string; db: any } | null = null;

async function getAdminFirestoreDb() {
  const f = getSettings().firebase;
  if (!f.projectId || !f.clientEmail || !f.privateKey) {
    throw new Error('Firebase 서비스 계정 정보(projectId, clientEmail, privateKey)가 필요합니다. 서비스 계정 JSON을 불러오거나 "웹 앱 설정" 방식을 선택하세요.');
  }
  const key = `${f.projectId}|${f.clientEmail}|${f.databaseId}|${f.privateKey.length}`;
  if (adminFs?.key === key) return adminFs.db;
  const { initializeApp, cert, getApps, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  for (const a of getApps()) if (a.name.startsWith('synergy-')) await deleteApp(a);
  const app = initializeApp(
    { credential: cert({ projectId: f.projectId, clientEmail: f.clientEmail, privateKey: f.privateKey.replace(/\\n/g, '\n') }) },
    `synergy-${Date.now()}`,
  );
  const db = f.databaseId && f.databaseId !== '(default)' ? getFirestore(app, f.databaseId) : getFirestore(app);
  adminFs = { key, db };
  return db;
}

class AdminFirestoreRepo<T> implements Repo<T> {
  constructor(private name: string) {}
  private async col() { return (await getAdminFirestoreDb()).collection(this.name); }
  async list() { const snap = await (await this.col()).get(); return snap.docs.map((d: any) => d.data() as T); }
  async get(id: string) { const d = await (await this.col()).doc(id).get(); return d.exists ? (d.data() as T) : undefined; }
  async put(id: string, item: T) { await (await this.col()).doc(id).set(cleanData(item)); }
  async putMany(items: { id: string; item: T }[]) {
    const db = await getAdminFirestoreDb();
    const col = db.collection(this.name);
    for (let i = 0; i < items.length; i += 400) {
      const batch = db.batch();
      items.slice(i, i + 400).forEach(({ id, item }) => batch.set(col.doc(id), cleanData(item)));
      await batch.commit();
    }
  }
  async remove(id: string) { await (await this.col()).doc(id).delete(); }
}

// ── 2) Firebase Web SDK (firebase-applet-config.json) ──
let webFs: { key: string; db: any } | null = null;

async function getWebFirestoreDb() {
  const f = getSettings().firebase;
  if (!f.projectId || !f.apiKey) {
    throw new Error('Firebase 웹 설정(projectId, apiKey)이 필요합니다.');
  }
  const key = `${f.projectId}|${f.apiKey}|${f.databaseId}`;
  if (webFs?.key === key) return webFs.db;
  const { initializeApp, getApps, deleteApp } = await import('firebase/app');
  const { getFirestore } = await import('firebase/firestore');
  for (const a of getApps()) if (a.name.startsWith('synergy-web-')) await deleteApp(a);
  const app = initializeApp(
    { projectId: f.projectId, apiKey: f.apiKey, appId: f.appId || undefined, authDomain: f.authDomain || undefined, storageBucket: f.storageBucket || undefined },
    `synergy-web-${Date.now()}`,
  );
  const db = f.databaseId && f.databaseId !== '(default)' ? getFirestore(app, f.databaseId) : getFirestore(app);
  webFs = { key, db };
  return db;
}

class WebFirestoreRepo<T> implements Repo<T> {
  constructor(private name: string) {}
  async list() {
    const db = await getWebFirestoreDb();
    const { collection, getDocs } = await import('firebase/firestore');
    const snap = await getDocs(collection(db, this.name));
    return snap.docs.map(d => d.data() as T);
  }
  async get(id: string) {
    const db = await getWebFirestoreDb();
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, this.name, id));
    return snap.exists() ? (snap.data() as T) : undefined;
  }
  async put(id: string, item: T) {
    const db = await getWebFirestoreDb();
    const { doc, setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, this.name, id), cleanData(item));
  }
  async putMany(items: { id: string; item: T }[]) {
    const db = await getWebFirestoreDb();
    const { doc, writeBatch } = await import('firebase/firestore');
    for (let i = 0; i < items.length; i += 400) {
      const batch = writeBatch(db);
      items.slice(i, i + 400).forEach(({ id, item }) => batch.set(doc(db, this.name, id), cleanData(item)));
      await batch.commit();
    }
  }
  async remove(id: string) {
    const db = await getWebFirestoreDb();
    const { doc, deleteDoc } = await import('firebase/firestore');
    await deleteDoc(doc(db, this.name, id));
  }
}

function getFirestoreRepo<T>(name: string): Repo<T> {
  return getSettings().firebase.authMode === 'webSdk' ? new WebFirestoreRepo<T>(name) : new AdminFirestoreRepo<T>(name);
}

const locals: Record<string, LocalRepo<any>> = {};
export const localRepo = <T>(name: string): LocalRepo<T> => (locals[name] ??= new LocalRepo<T>(name));

export function getRepo<T>(name: string): Repo<T> {
  return getSettings().firebase.storage === 'firestore' ? getFirestoreRepo<T>(name) : localRepo<T>(name);
}

export const storageMode = () => getSettings().firebase.storage;

/** Firestore 연결 테스트 */
export async function testFirestore() {
  const f = getSettings().firebase;
  try {
    const repo = getFirestoreRepo<{ at: string }>('_health');
    await repo.put('ping', { at: new Date().toISOString() });
    const got = await repo.get('ping');
    return !!got;
  } catch (e: any) {
    const msg = String(e?.message || e);
    if (f.authMode === 'webSdk' && /permission|denied/i.test(msg)) {
      throw new Error('Firestore 보안 규칙이 접근을 차단했습니다 (PERMISSION_DENIED). Firebase 콘솔에서 firestore.rules에 products/orders 권한을 허용하거나, "서비스 계정 키(JSON)" 방식을 사용하세요.');
    }
    throw e;
  }
}

/** 로컬 → Firestore 업로드 */
export async function migrateLocalToFirestore(collections: string[]) {
  const result: Record<string, number> = {};
  for (const name of collections) {
    const items = await localRepo<any>(name).list();
    const idKey = name === 'orders' ? 'orderId' : 'id';
    await getFirestoreRepo<any>(name).putMany(items.map(item => ({ id: String(item[idKey]), item })));
    result[name] = items.length;
  }
  return result;
}
