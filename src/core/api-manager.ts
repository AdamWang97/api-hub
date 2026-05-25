import { getDb, saveDb } from './db/index';
import type { Project, ApiRecord, Credential, Endpoint, UsageRecord, BalanceSnapshot, ApiStats } from './types';
import type { Database } from 'sql.js';

function runStmt(db: Database, sql: string, params: (string | number | null | Uint8Array)[] = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
}

export class ApiManager {
  private async db(): Promise<Database> {
    return getDb();
  }

  private genId(): string {
    return crypto.randomUUID();
  }

  // ---- Projects ----

  async listProjects(): Promise<Project[]> {
    const db = await this.db();
    const res = db.exec('SELECT * FROM projects ORDER BY created_at DESC');
    if (!res.length) return [];
    return res[0].values.map((r) => ({
      id: r[0] as string, name: r[1] as string, path: r[2] as string, created_at: r[3] as string,
    }));
  }

  async addProject(name: string, projectPath: string): Promise<Project> {
    const db = await this.db();
    const id = this.genId();
    const created_at = new Date().toISOString();
    runStmt(db, 'INSERT INTO projects (id, name, path, created_at) VALUES (?, ?, ?, ?)', [id, name, projectPath, created_at]);
    saveDb(db);
    return { id, name, path: projectPath, created_at };
  }

  async removeProject(id: string): Promise<void> {
    const db = await this.db();
    runStmt(db, 'DELETE FROM usage WHERE api_id IN (SELECT id FROM apis WHERE project_id = ?)', [id]);
    runStmt(db, 'DELETE FROM endpoints WHERE api_id IN (SELECT id FROM apis WHERE project_id = ?)', [id]);
    runStmt(db, 'DELETE FROM credentials WHERE api_id IN (SELECT id FROM apis WHERE project_id = ?)', [id]);
    runStmt(db, 'DELETE FROM apis WHERE project_id = ?', [id]);
    runStmt(db, 'DELETE FROM projects WHERE id = ?', [id]);
    saveDb(db);
  }

  // ---- APIs ----

  async listApis(projectId?: string): Promise<ApiRecord[]> {
    const db = await this.db();
    const res = projectId
      ? (() => { const s = db.prepare('SELECT * FROM apis WHERE project_id = ? ORDER BY created_at DESC'); s.bind([projectId]); const rows: any[][] = []; while (s.step()) rows.push(Object.values(s.getAsObject())); s.free(); return [{ columns: [], values: rows }]; })()
      : db.exec('SELECT * FROM apis ORDER BY created_at DESC');
    if (!res.length) return [];
    return res[0].values.map((r) => ({
      id: r[0] as string, project_id: r[1] as string, platform: r[2] as string,
      slug: r[3] as string, status: r[4] as ApiRecord['status'], base_url: r[5] as string | null,
      auth_type: r[6] as string | null, doc_url: r[7] as string | null, notes: r[8] as string | null,
      component: r[9] as string | null, created_at: r[10] as string,
    }));
  }

  async getApiBySlug(slug: string): Promise<ApiRecord | null> {
    const db = await this.db();
    const stmt = db.prepare('SELECT * FROM apis WHERE slug = ?');
    stmt.bind([slug]);
    if (!stmt.step()) { stmt.free(); return null; }
    const obj = stmt.getAsObject() as any;
    stmt.free();
    return {
      id: obj.id, project_id: obj.project_id, platform: obj.platform,
      slug: obj.slug, status: obj.status, base_url: obj.base_url,
      auth_type: obj.auth_type, doc_url: obj.doc_url, notes: obj.notes,
      component: obj.component, created_at: obj.created_at,
    };
  }

  async addApi(data: Omit<ApiRecord, 'id' | 'created_at'>): Promise<ApiRecord> {
    const db = await this.db();
    const id = this.genId();
    const created_at = new Date().toISOString();
    runStmt(db,
      'INSERT INTO apis (id, project_id, platform, slug, status, base_url, auth_type, doc_url, notes, component, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, data.project_id, data.platform, data.slug, data.status, data.base_url, data.auth_type, data.doc_url, data.notes, data.component, created_at]
    );
    saveDb(db);
    return { ...data, id, created_at };
  }

  async updateApi(id: string, data: Partial<ApiRecord>): Promise<void> {
    const db = await this.db();
    const fields: string[] = [];
    const values: (string | null)[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (k === 'id' || k === 'created_at') continue;
      fields.push(`${k} = ?`);
      values.push(v as string | null);
    }
    if (!fields.length) return;
    values.push(id);
    runStmt(db, `UPDATE apis SET ${fields.join(', ')} WHERE id = ?`, values);
    saveDb(db);
  }

  async removeApi(id: string): Promise<void> {
    const db = await this.db();
    runStmt(db, 'DELETE FROM usage WHERE api_id = ?', [id]);
    runStmt(db, 'DELETE FROM endpoints WHERE api_id = ?', [id]);
    runStmt(db, 'DELETE FROM credentials WHERE api_id = ?', [id]);
    runStmt(db, 'DELETE FROM apis WHERE id = ?', [id]);
    saveDb(db);
  }

  // ---- Credentials ----

  async getCredentials(apiId: string): Promise<Credential[]> {
    const db = await this.db();
    const stmt = db.prepare('SELECT * FROM credentials WHERE api_id = ?');
    stmt.bind([apiId]);
    const rows: any[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows.map((r) => ({
      id: r.id as string, api_id: r.api_id as string, key: r.key as string, value: r.value as string, label: r.label as string,
    }));
  }

  async addCredential(apiId: string, key: string, value: string, label: string): Promise<Credential> {
    const db = await this.db();
    const id = this.genId();
    runStmt(db, 'INSERT INTO credentials (id, api_id, key, value, label) VALUES (?, ?, ?, ?, ?)', [id, apiId, key, value, label]);
    saveDb(db);
    return { id, api_id: apiId, key, value, label };
  }

  async removeCredential(id: string): Promise<void> {
    const db = await this.db();
    runStmt(db, 'DELETE FROM credentials WHERE id = ?', [id]);
    saveDb(db);
  }

  // ---- Endpoints ----

  async getEndpoints(apiId: string): Promise<Endpoint[]> {
    const db = await this.db();
    const stmt = db.prepare('SELECT * FROM endpoints WHERE api_id = ?');
    stmt.bind([apiId]);
    const rows: any[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows.map((r) => ({
      id: r.id as string, api_id: r.api_id as string, method: r.method as Endpoint['method'],
      path: r.path as string, purpose: r.purpose as string | null, params_json: r.params_json as string | null,
      response_example: r.response_example as string | null,
    }));
  }

  async addEndpoint(apiId: string, method: string, epPath: string, purpose: string | null = null, paramsJson: string | null = null, responseExample: string | null = null): Promise<Endpoint> {
    const db = await this.db();
    const id = this.genId();
    runStmt(db, 'INSERT INTO endpoints (id, api_id, method, path, purpose, params_json, response_example) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, apiId, method, epPath, purpose, paramsJson, responseExample]);
    saveDb(db);
    return { id, api_id: apiId, method: method as Endpoint['method'], path: epPath, purpose, params_json: paramsJson, response_example: responseExample };
  }

  // ---- Usage ----

  async getUsage(apiId: string): Promise<UsageRecord[]> {
    const db = await this.db();
    const stmt = db.prepare('SELECT * FROM usage WHERE api_id = ? ORDER BY date DESC');
    stmt.bind([apiId]);
    const rows: any[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows.map((r) => ({
      id: r.id as string, api_id: r.api_id as string, date: r.date as string,
      tokens_in: r.tokens_in as number | null, tokens_out: r.tokens_out as number | null,
      cost: r.cost as number | null, requests: r.requests as number | null, raw_data: r.raw_data as string | null,
    }));
  }

  async addUsage(apiId: string, date: string, data: { tokens_in?: number; tokens_out?: number; cost?: number; requests?: number; raw_data?: string }): Promise<UsageRecord> {
    const db = await this.db();
    const id = this.genId();
    runStmt(db, 'INSERT INTO usage (id, api_id, date, tokens_in, tokens_out, cost, requests, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, apiId, date, data.tokens_in ?? null, data.tokens_out ?? null, data.cost ?? null, data.requests ?? null, data.raw_data ?? null]);
    saveDb(db);
    return { id, api_id: apiId, date, tokens_in: data.tokens_in ?? null, tokens_out: data.tokens_out ?? null, cost: data.cost ?? null, requests: data.requests ?? null, raw_data: data.raw_data ?? null };
  }

  // ---- Stats ----

  async getStats(): Promise<ApiStats> {
    const db = await this.db();
    const apis = db.exec('SELECT COUNT(*) as c FROM apis');
    const totalApis = apis.length ? Number(apis[0].values[0][0]) : 0;

    const projects = db.exec('SELECT COUNT(*) as c FROM projects');
    const totalProjects = projects.length ? Number(projects[0].values[0][0]) : 0;

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const stmt = db.prepare('SELECT COALESCE(SUM(cost), 0) as c FROM usage WHERE date >= ?');
    stmt.bind([monthStart]);
    stmt.step();
    const monthlyCost = Number(stmt.getAsObject().c);
    stmt.free();

    return { totalApis, paidApis: 0, monthlyCost, totalProjects };
  }

  // ---- Balance ----

  async addBalanceSnapshot(apiId: string, data: { balance: number; currency: string; total_used?: number; raw_response?: string }): Promise<BalanceSnapshot> {
    const db = await this.db();
    const id = this.genId();
    const queried_at = new Date().toISOString();
    runStmt(db,
      'INSERT INTO balance_snapshots (id, api_id, balance, currency, total_used, raw_response, queried_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, apiId, data.balance, data.currency, data.total_used ?? null, data.raw_response ?? null, queried_at]
    );
    saveDb(db);
    return { id, api_id: apiId, balance: data.balance, currency: data.currency, total_used: data.total_used ?? null, raw_response: data.raw_response ?? null, queried_at };
  }

  async getLatestBalance(apiId: string): Promise<BalanceSnapshot | null> {
    const db = await this.db();
    const stmt = db.prepare('SELECT * FROM balance_snapshots WHERE api_id = ? ORDER BY queried_at DESC LIMIT 1');
    stmt.bind([apiId]);
    if (!stmt.step()) { stmt.free(); return null; }
    const r = stmt.getAsObject() as any;
    stmt.free();
    return { id: r.id, api_id: r.api_id, balance: r.balance, currency: r.currency, total_used: r.total_used, raw_response: r.raw_response, queried_at: r.queried_at };
  }

  async getAllLatestBalances(): Promise<Map<string, BalanceSnapshot>> {
    const db = await this.db();
    const result = new Map<string, BalanceSnapshot>();
    const res = db.exec('SELECT b.* FROM balance_snapshots b INNER JOIN (SELECT api_id, MAX(queried_at) as qat FROM balance_snapshots GROUP BY api_id) latest ON b.api_id = latest.api_id AND b.queried_at = latest.qat');
    if (!res.length) return result;
    for (const r of res[0].values) {
      const snap: BalanceSnapshot = { id: r[0] as string, api_id: r[1] as string, balance: r[2] as number, currency: r[3] as string, total_used: r[4] as number | null, raw_response: r[5] as string | null, queried_at: r[6] as string };
      result.set(snap.api_id, snap);
    }
    return result;
  }

  // ---- Helpers ----

  async getApiFull(slug: string) {
    const api = await this.getApiBySlug(slug);
    if (!api) return null;
    const [credentials, endpoints, usage, projects] = await Promise.all([
      this.getCredentials(api.id),
      this.getEndpoints(api.id),
      this.getUsage(api.id),
      this.listProjects(),
    ]);
    const project = projects.find((p) => p.id === api.project_id) ?? null;
    return { api, credentials, endpoints, usage, project };
  }
}
