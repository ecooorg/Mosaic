/** Shared test stub: answers the Worker's Gemini HTTP calls with a `(model, { messages }) => ({ response })` function. */
export const geminiReply = text => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });

const unexpected = async url => { throw new Error('Unexpected fetch ' + url); };

export function modelFetch(run, other = unexpected) {
  return async (url, init) => {
    const model = /models\/([^:]+):generateContent/.exec(String(url))?.[1];
    if (!model) return other(url, init);
    const body = JSON.parse(init.body);
    const messages = [
      { role: 'system', content: body.systemInstruction?.parts?.[0]?.text || '' },
      ...body.contents.map(item => ({ role: item.role === 'model' ? 'assistant' : 'user', content: item.parts[0].text }))
    ];
    const output = await run(model, { messages });
    return geminiReply(output.response);
  };
}
