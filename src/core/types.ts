export interface Project {
  id: string;
  name: string;
  path: string;
  created_at: string;
}

export interface ApiRecord {
  id: string;
  project_id: string;
  platform: string;
  slug: string;
  status: '使用中' | '已停用';
  base_url: string | null;
  auth_type: string | null;
  doc_url: string | null;
  notes: string | null;
  component: string | null;
  created_at: string;
}

export interface Credential {
  id: string;
  api_id: string;
  key: string;
  value: string;
  label: string;
}

export interface Endpoint {
  id: string;
  api_id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  purpose: string | null;
  params_json: string | null;
  response_example: string | null;
}

export interface UsageRecord {
  id: string;
  api_id: string;
  date: string;
  tokens_in: number | null;
  tokens_out: number | null;
  cost: number | null;
  requests: number | null;
  raw_data: string | null;
}

export interface ApiPageProps {
  api: ApiRecord;
  credentials: Credential[];
  endpoints: Endpoint[];
  usage: UsageRecord[];
  project: Project | null;
}

export interface BalanceSnapshot {
  id: string;
  api_id: string;
  balance: number;
  currency: string;
  total_used: number | null;
  raw_response: string | null;
  queried_at: string;
}

export interface ApiStats {
  totalApis: number;
  paidApis: number;
  monthlyCost: number;
  totalProjects: number;
}
