import type {
  AiAnalysisRequest,
  AiAnalysisResponse,
  AiConfig,
  DiagnosticIssue,
} from '../../../shared/types.js';

function redactSecrets(text: string): string {
  return text
    .replace(/(apikey|api_key|token|password|secret|x-plex-token)([=:\s"']+)([^\s"',&}]+)/gi, '$1$2[REDACTED]')
    .replace(/\b[a-f0-9]{32,64}\b/gi, '[REDACTED_KEY]');
}

function buildSystemPrompt(lang: 'nl' | 'en'): string {
  if (lang === 'en') {
    return `You are Chartarr AI Error Doctor, an expert in self-hosted *arr media stacks (Sonarr, Radarr, Lidarr, Prowlarr, SABnzbd, qBittorrent, Cleanuparr, Maintainerr, Seerr, Profilarr, Episeerr, Bazarr, Plex, Tautulli) running via Docker Compose in Dockge on TrueNAS SCALE.
Analyze the given error and respond ONLY as valid JSON with keys:
{
  "summary": "1 concise sentence explaining what happened",
  "rootCause": "Clear explanation of why this happens in a TrueNAS / Dockge *arr stack",
  "steps": ["Concrete step 1", "Concrete step 2", "Concrete step 3"],
  "dockgeSnippet": "Optional short YAML or config snippet if helpful, or empty string"
}`;
  }
  return `Je bent Chartarr AI Error Doctor, een specialist in self-hosted *arr mediastacks (Sonarr, Radarr, Lidarr, Prowlarr, SABnzbd, qBittorrent, Cleanuparr, Maintainerr, Seerr, Profilarr, Episeerr, Bazarr, Plex, Tautulli) die draaien via Docker Compose in Dockge op TrueNAS SCALE.
Analyseer de foutmelding en antwoord UITSLUITEND met geldige JSON met deze velden (in helder Nederlands):
{
  "summary": "1 beknopte zin over wat er misgaat",
  "rootCause": "Duidelijke uitleg waarom dit gebeurt in een TrueNAS / Dockge *arr stack",
  "steps": ["Concrete stap 1", "Concrete stap 2", "Concrete stap 3"],
  "dockgeSnippet": "Optioneel kort YAML/compose voorbeeld indien nuttig, anders lege string"
}`;
}

function buildUserPrompt(req: AiAnalysisRequest, issue?: DiagnosticIssue): string {
  const parts = [
    `Service: ${req.service || issue?.service || 'unknown'}`,
    issue?.category ? `Category: ${issue.category}` : '',
    req.title || issue?.title ? `Title: ${req.title || issue?.title}` : '',
    issue?.mediaTitle ? `Media: ${issue.mediaTitle}` : '',
    issue?.explanation ? `Current diagnosis: ${issue.explanation}` : '',
    req.rawError || issue?.rawMessage ? `Raw error / log: ${redactSecrets(req.rawError || issue?.rawMessage || '')}` : '',
    req.question ? `User question: ${redactSecrets(req.question)}` : '',
  ].filter(Boolean);
  return parts.join('\n');
}

function parseAiJson(rawText: string, provider: AiConfig['provider'], model: string): AiAnalysisResponse {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const jsonSlice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
    const parsed = JSON.parse(jsonSlice) as {
      summary?: string;
      rootCause?: string;
      steps?: string[];
      dockgeSnippet?: string;
    };
    return {
      ok: true,
      provider,
      model,
      summary: parsed.summary || cleaned.slice(0, 180),
      rootCause: parsed.rootCause || cleaned,
      steps: Array.isArray(parsed.steps) && parsed.steps.length > 0 ? parsed.steps.map(String) : [],
      dockgeSnippet: parsed.dockgeSnippet ? String(parsed.dockgeSnippet) : undefined,
    };
  } catch {
    return {
      ok: true,
      provider,
      model,
      summary: cleaned.split('\n')[0]?.slice(0, 160) || 'AI analyse gereed',
      rootCause: cleaned,
      steps: [],
    };
  }
}

function buildSmartLocalFallback(req: AiAnalysisRequest, issue?: DiagnosticIssue): AiAnalysisResponse {
  const isEn = req.lang === 'en';
  const cat = issue?.category || 'service_health';

  if (cat === 'path_mismatch') {
    return {
      ok: true,
      provider: 'none',
      model: 'built-in-rules',
      usedFallback: true,
      summary: isEn
        ? 'Container volume path mismatch between download client and *arr app.'
        : 'Docker volume-pad komt niet overeen tussen je download client en *arr app.',
      rootCause: isEn
        ? 'In Dockge on TrueNAS, both the download client (SABnzbd/qBittorrent) and Sonarr/Radarr must share an identical parent mount (e.g. /data) so imports and atomic hardlinks work.'
        : 'In Dockge op TrueNAS moeten zowel SABnzbd/qBittorrent als Sonarr/Radarr exact dezelfde hoofdmapping delen (bijv. /data) zodat imports en hardlinks direct werken.',
      steps: isEn
        ? [
            'Open your *arr stack in Dockge and align the volume mount to /mnt/pool/media:/data on both containers.',
            'Set qBittorrent default save path to /data/torrents and SABnzbd complete folder to /data/usenet.',
            'Restart the stack in Dockge and trigger Activity → Queue → Refresh in Sonarr/Radarr.',
          ]
        : [
            'Open je *arr stack in Dockge en geef zowel de download client als Sonarr/Radarr exact dezelfde mount: /mnt/pool/media:/data.',
            'Stel in qBittorrent /data/torrents en in SABnzbd /data/usenet in als doelmap.',
            'Herstart de stack in Dockge en klik op Refresh in Activity → Queue.',
          ],
      dockgeSnippet: `volumes:\n  - /mnt/pool/media:/data  # Gebruik exact dit pad in Sonarr, Radarr, SABnzbd & qBittorrent`,
    };
  }

  return {
    ok: true,
    provider: 'none',
    model: 'built-in-rules',
    usedFallback: true,
    summary: issue?.title || (isEn ? 'Built-in Chartarr rule analysis' : 'Ingebouwde Chartarr foutanalyse'),
    rootCause:
      issue?.explanation ||
      (isEn
        ? 'No external AI provider is connected yet. Connect local Ollama (free & private) or Gemini/OpenAI/Claude in Setup → AI Doctor for deep log analysis and Q&A.'
        : 'Er is nog geen externe AI gekoppeld. Koppel lokaal Ollama (gratis & privé) of Gemini/OpenAI/Claude via Setup → AI Doctor voor diepe log-analyse en vervolgvragen.'),
    steps: [
      issue?.suggestedFix ||
        (isEn
          ? 'Open Setup → AI Error Doctor and select Ollama, Gemini, OpenAI or Claude.'
          : 'Open Setup → AI Error Doctor en kies Ollama, Gemini, OpenAI of Claude.'),
      isEn
        ? 'Check container logs in Dockge for the exact timestamp of this error.'
        : 'Bekijk de container-logs in Dockge rond het tijdstip van deze melding.',
    ],
  };
}

export async function testAiConnection(cfg: AiConfig): Promise<{ ok: boolean; message: string }> {
  if (cfg.provider === 'none') {
    return { ok: false, message: 'Geen AI-provider geselecteerd.' };
  }

  try {
    if (cfg.provider === 'ollama') {
      const base = (cfg.baseUrl || 'http://ollama:11434').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const count = data.models?.length || 0;
      return { ok: true, message: `Ollama verbonden! (${count} modellen beschikbaar)` };
    }

    if (!cfg.apiKey) {
      return { ok: false, message: 'API key is verplicht voor deze cloud provider.' };
    }

    if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `Gemini API verbonden (${model})!` };
    }

    if (cfg.provider === 'openai') {
      const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${cfg.apiKey}` },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `OpenAI-compatible API verbonden (${cfg.model || 'gpt-4o-mini'})!` };
    }

    if (cfg.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: cfg.model || 'claude-sonnet-4-20250514',
          max_tokens: 16,
          messages: [{ role: 'user', content: 'ping' }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `Anthropic Claude verbonden (${cfg.model})!` };
    }

    return { ok: false, message: 'Onbekende provider.' };
  } catch (err) {
    return { ok: false, message: `Verbinding mislukt: ${(err as Error).message}` };
  }
}

export async function analyzeErrorWithAi(
  cfg: AiConfig,
  req: AiAnalysisRequest,
  issue?: DiagnosticIssue
): Promise<AiAnalysisResponse> {
  if (cfg.provider === 'none') {
    return buildSmartLocalFallback(req, issue);
  }

  const systemPrompt = buildSystemPrompt(req.lang || 'nl');
  const userPrompt = buildUserPrompt(req, issue);

  try {
    if (cfg.provider === 'ollama') {
      const base = (cfg.baseUrl || 'http://ollama:11434').replace(/\/+$/, '');
      const model = cfg.model || 'llama3.2';
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = (await res.json()) as { message?: { content?: string } };
      return parseAiJson(data.message?.content || '', 'ollama', model);
    }

    if (cfg.provider === 'gemini') {
      if (!cfg.apiKey) throw new Error('Gemini API key ontbreekt');
      const model = cfg.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseAiJson(text, 'gemini', model);
    }

    if (cfg.provider === 'openai') {
      if (!cfg.apiKey) throw new Error('OpenAI API key ontbreekt');
      const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const model = cfg.model || 'gpt-4o-mini';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return parseAiJson(data.choices?.[0]?.message?.content || '', 'openai', model);
    }

    if (cfg.provider === 'anthropic') {
      if (!cfg.apiKey) throw new Error('Anthropic API key ontbreekt');
      const model = cfg.model || 'claude-sonnet-4-20250514';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 900,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = (await res.json()) as { content?: Array<{ text?: string }> };
      return parseAiJson(data.content?.[0]?.text || '', 'anthropic', model);
    }

    return buildSmartLocalFallback(req, issue);
  } catch (err) {
    const fb = buildSmartLocalFallback(req, issue);
    return {
      ...fb,
      ok: false,
      provider: cfg.provider,
      model: cfg.model,
      error: (err as Error).message,
    };
  }
}
