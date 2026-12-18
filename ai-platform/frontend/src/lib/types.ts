export type Role = "owner" | "admin" | "manager" | "member" | "viewer";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface Conversation {
  id: number;
  title: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  provider: string | null;
  model: string | null;
  status: "complete" | "stopped" | "error" | "streaming";
  created_at: string;
  notices?: string[];
}

export interface ConversationDetail extends Conversation {
  messages: Message[];
}

export interface ModelInfo {
  key: string;
  provider: string;
  id: string;
  label: string;
  context: number | null;
  capabilities: string[];
  free_basis: string;
}

export interface Usage {
  minute_used: number;
  minute_cap: number;
  day_used: number;
  day_cap: number;
  day_remaining: number;
  cooldown_s: number;
}

export interface ProviderReport {
  name: string;
  label: string;
  kind: "cloud" | "local";
  state: "unknown" | "not_configured" | "connected" | "no_free_models" | "error" | "unreachable";
  error: string | null;
  last_success: string | null;
  models: ModelInfo[];
  usage: Usage;
  remote_quota: { used_today?: number; limit_today?: number; remaining_today?: number; error?: string } | null;
  quota_reset: string;
  free_terms: string;
  payment_blocked: boolean;
}

export type ChatEvent =
  | { type: "meta"; provider: string; model: string; label: string; task: { needs: string[] } }
  | { type: "delta"; text: string }
  | { type: "notice"; message: string }
  | { type: "error"; kind: string; message: string }
  | { type: "done"; message_id: number; status: Message["status"] };
