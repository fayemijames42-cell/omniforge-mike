import assert from 'node:assert/strict';
import {once} from 'node:events';
import {startLocalServer} from '../server/local-runtime.mjs';

const server = startLocalServer({port:0});
try {
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const healthResponse = await fetch(base + '/api/health');
  assert.equal(healthResponse.status,200);
  const health = await healthResponse.json();
  assert.equal(health.mode,'local-only');
  assert.equal(health.cloudflare,false);
  assert.equal(health.modelReady,true,'Start Ollama and install the configured model before running acceptance.');

  const home = await fetch(base + '/');
  assert.equal(home.status,200);
  assert.match(await home.text(),/omniforge-local-runtime/);

  async function send(message) {
    const response = await fetch(base + '/api/chat',{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({message,reasoningMode:'quick'}),
      signal:AbortSignal.timeout(120000)
    });
    const data = await response.json();
    assert.equal(response.status,200,data.error);
    return data;
  }

  const result = await send('Calculate (12 + 8) * 3^2');
  assert.equal(result.provider,'local-calculator');
  assert.equal(result.reply,'(12 + 8) * 3^2 = 180');

  const start = performance.now();
  const modelReply = await send('Which gas do humans need to breathe? Answer in one short sentence.');
  assert.equal(modelReply.live,true);
  assert.equal(modelReply.provider,'local-ollama');
  assert.equal(modelReply.model,health.model);
  assert.match(modelReply.reply,/\boxygen\b/i);
  console.log(JSON.stringify({model:health.model,reply:modelReply.reply,elapsedMs:Math.round(performance.now()-start)}));
} finally {
  await new Promise(resolve=>server.close(resolve));
}
