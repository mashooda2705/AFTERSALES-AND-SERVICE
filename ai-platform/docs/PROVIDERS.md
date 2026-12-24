# Free AI providers: what was checked and how the platform uses them

Checked 18 December 2026 against the providers' own documentation where it was reachable. Free terms change; the platform re-reads each provider's model list every 10 minutes and the zero-spend guard refuses anything that is not on the current free list. Re-check this page every few months.

| | Ollama (local) | Google Gemini API | Groq | OpenRouter | Cloudflare Workers AI |
|---|---|---|---|---|---|
| API available | Yes, on your machine (`/v1` OpenAI-compatible, `/api/tags`) | Yes (OpenAI-compatible endpoint `/v1beta/openai`) | Yes (OpenAI-compatible) | Yes (OpenAI-compatible) | Yes (OpenAI-compatible `/ai/v1`) |
| Recurring free use | Unlimited (your hardware) | Free tier, daily quota | Free plan, daily quota | `:free` models, daily quota | 10,000 neurons per day |
| Limits | Your RAM/GPU | Per project and model; community-tracked ~10 req/min, ~1,500 req/day on Flash models; Google says see AI Studio rate-limit page | Per model, e.g. gpt-oss-120b: 10 req/min, 100 req/day, 8K tokens/min, 200K tokens/day (rate-limits page) | 20 req/min; 50 req/day if you bought < 10 credits, 1,000/day otherwise | 10,000 neurons/day (requests use different neuron amounts by model) |
| Reset | n/a | Midnight Pacific time | 00:00 UTC | 00:00 UTC | 00:00 UTC |
| Card needed | No | No (only to enable billing, which we must never do) | No for Free plan | No | No for Workers Free plan |
| What happens at the limit | n/a | 429 error | 429 error on the Free plan | 429 error | Requests fail until reset; **not charged** on the Free plan |
| Models used | Every pulled chat model (embedding models skipped) | Only `gemini-*flash*` and `gemma*` | All active chat models; whisper/guard/tts models blocked | Only ids ending `:free` **and** all listed prices zero | Text-generation models from the account's catalogue |
| Privacy | Stays on your machine | Free tier: Google may use prompts and answers to improve its products | See Groq terms | Some free endpoints may log or train on prompts; switch those off in OpenRouter > Settings > Privacy | See Cloudflare terms |
| Commercial use | Depends on each model's licence (e.g. Llama, Gemma, Qwen licences) | Allowed under Gemini API terms; check regional rules | Allowed under Groq terms | Per model / host | Per model licence |
| Regional eligibility | Anywhere | Check ai.google.dev "available regions" for your country before relying on it | Check Groq console | Global | Global |

Sources: Groq rate limits (console.groq.com/docs/rate-limits), Gemini rate limits (ai.google.dev/gemini-api/docs/rate-limits), Cloudflare Workers AI pricing (developers.cloudflare.com/workers-ai/platform/pricing), OpenRouter limits (openrouter.ai/docs/api/reference/limits).

## How zero-spend protection works (backend/app/providers/guard.py)

1. **No paid adapters exist.** Only the five classes in `FREE_PROVIDERS` can be called. There is no OpenAI, Anthropic or other paid integration in the code.
2. **Free list only.** A model can be used only if it is in that provider's current free list (`list_models`). OpenRouter models must end in `:free` and every listed price must be `0`, and OpenRouter is told `allow_fallbacks: false` so it cannot swap in another endpoint.
3. **Blocked names.** Names containing `pro`, `ultra`, `image`, `imagen`, `veo`, `tts`, `audio`, `embedding`, `guard`, `whisper`, `orpheus` or `live` are refused (setting `BLOCKED_MODEL_PATTERNS`).
4. **Local caps below the free allowance.** Per-minute and per-day request caps per provider (`*_RPM`, `*_RPD` in `.env`) stop the platform before the provider does. Every request is logged in `provider_calls`.
5. **Payment answers switch a provider off.** An HTTP 402 marks the provider as payment-blocked until the server restarts and someone reviews it.
6. **Fallback stays free.** On a limit or outage, Auto mode tries the next *free* model. When all are exhausted it says so and suggests waiting for the reset or using a local model. It never moves to a paid route.

### What the code cannot enforce (your part)
- Do **not** enable billing in Google AI Studio / Google Cloud for the project whose key you use. With billing on, the same calls are charged.
- Keep Groq on the **Free** plan and Cloudflare on the **Workers Free** plan.
- Do not buy OpenRouter credits with auto top-up. With zero credits, OpenRouter cannot charge.
- Use one account per provider. Rotating accounts to get more quota breaks the providers' terms, and the platform does not support it.

## Not integrated, and why
| Service | Reason |
|---|---|
| Claude API, OpenAI API | No free recurring API tier (paid only). Claude.ai / ChatGPT website plans are not API access. |
| Gemini image (Nano Banana) and Veo video | No free API tier: billing required. |
| AI Horde (images) | Free and community-run; planned for Phase 4 (Creative Studio). |
| ComfyUI / Stable Diffusion locally | Planned for Phase 4; needs a capable GPU. |
