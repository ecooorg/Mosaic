import { pathToFileURL } from 'node:url';

export async function runOpenAiLiveSmoke(options = {}) {
  const apiKey = String(options.apiKey ?? process.env.OPENAI_API_KEY ?? '').trim();
  if (!apiKey) return { status: 'not_configured' };
  const model = String(options.model ?? process.env.OPENAI_MODEL ?? 'gpt-6-luna').trim();
  if (!/^[A-Za-z0-9._-]{2,100}$/.test(model)) {
    const error = new Error('OpenAI smoke configuration rejected.');
    error.code = 'INVALID_MODEL_ID';
    throw error;
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      model,
      input: 'Reply with exactly OK.',
      max_output_tokens: 16,
      store: false,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('OpenAI API smoke request failed.');
    error.code = 'OPENAI_HTTP_' + response.status;
    error.status = response.status;
    error.providerErrorType = typeof payload?.error?.type === 'string'
      ? payload.error.type.slice(0, 80)
      : 'unknown';
    throw error;
  }
  if (typeof payload?.id !== 'string' || payload.status !== 'completed') {
    const error = new Error('OpenAI API smoke response was incomplete.');
    error.code = 'OPENAI_RESPONSE_INVALID';
    throw error;
  }
  return { status: 'pass', model, responseIdPresent: true };
}

async function main() {
  try {
    const result = await runOpenAiLiveSmoke();
    if (result.status === 'not_configured') {
      process.stdout.write('OPENAI=NOT_CONFIGURED\n');
      return;
    }
    process.stdout.write('OPENAI=PASS model=' + result.model + '\n');
  } catch (error) {
    const code = /^[A-Z0-9_]{1,80}$/.test(String(error?.code || '')) ? error.code : 'OPENAI_SMOKE_FAILED';
    process.stderr.write('OPENAI=FAIL code=' + code + '\n');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
