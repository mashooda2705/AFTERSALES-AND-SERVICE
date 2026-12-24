import type { ModelInfo } from "../lib/types";

const PROVIDER_NAMES: Record<string, string> = {
  ollama: "Local (Ollama)",
  gemini: "Google Gemini, free tier",
  groq: "Groq, free plan",
  openrouter: "OpenRouter, free models",
  cloudflare: "Cloudflare Workers AI, free plan",
};

export default function ModelPicker({ models, value, onChange }: { models: ModelInfo[]; value: string; onChange: (v: string) => void }) {
  const groups = models.reduce<Record<string, ModelInfo[]>>((acc, m) => {
    (acc[m.provider] ||= []).push(m);
    return acc;
  }, {});
  const missing = value !== "auto" && !models.some((m) => m.key === value);
  return (
    <select value={missing ? "auto" : value} onChange={(e) => onChange(e.target.value)} aria-label="Model"
      className="max-w-[16rem] truncate rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-900">
      <option value="auto">Auto (best free model for the task)</option>
      {Object.entries(groups).map(([p, ms]) => (
        <optgroup key={p} label={PROVIDER_NAMES[p] ?? p}>
          {ms.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}{m.capabilities.includes("code") ? " · code" : ""}{m.capabilities.includes("reasoning") ? " · reasoning" : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
