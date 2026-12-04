/* One product experience; optional provider details and owner-only connections. No keys in localStorage. */
(function () {
  'use strict';
  const E = window.OMNI.esc, $ = s => document.querySelector(s);
  let ownerToken = '', catalog = null;
  async function withDeadline(work, signal, timeout) {
    const controller = new AbortController();
    let timer, abort;
    const stopped = new Promise((_, reject) => {
      abort = () => {
        reject(new DOMException('Request cancelled.', 'AbortError'));
        controller.abort();
      };
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => {
        const error = Error('The request timed out. Please try again.');
        error.code = 'REQUEST_TIMEOUT';
        reject(error);
        controller.abort();
      }, timeout);
    });
    try {
      return await Promise.race([stopped, Promise.resolve().then(() => {
        if (!controller.signal.aborted) return work(controller.signal);
      })]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  function retrySeconds(response, data) {
    const header = response.headers.get('retry-after');
    const seconds = header && /^\d+$/.test(header) ? Number(header) : (Date.parse(header) - Date.now()) / 1000;
    const valid = [seconds, data.retryAfter].map(Number).filter(value => Number.isFinite(value) && value > 0);
    return valid.length ? Math.ceil(Math.max(...valid)) : null;
  }
  async function request(path, { body, method = body ? 'POST' : 'GET', signal, timeout = 110000, owner = false } = {}) {
    return withDeadline(async requestSignal => {
      const headers = {};
      if (body && !(body instanceof FormData)) headers['content-type'] = 'application/json';
      if (owner) headers.authorization = 'Bearer ' + ownerToken;
      const response = await fetch(path, { method, headers, body: body ? body instanceof FormData ? body : JSON.stringify(body) : undefined, signal: requestSignal });
      let data;
      try { data = await response.json(); } catch { throw Error('The server returned an unreadable response.'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('The server returned an unreadable response.');
      if (!response.ok) {
        const error = Error(typeof data.error === 'string' ? data.error.slice(0, 400) : 'Request failed.');
        error.code = data.code;
        error.status = response.status;
        error.retryAfter = retrySeconds(response, data);
        // Deliberately accept only short human-readable status fields. Upstream
        // provider error bodies, credentials and raw request data are never shown.
        const diagnostic = data.diagnostics;
        if (diagnostic && typeof diagnostic === 'object') {
          const providers = Array.isArray(diagnostic.providers) ? diagnostic.providers : [];
          error.providerDiagnostics = providers.slice(0, 5).filter(item => item && typeof item.provider === 'string' && typeof item.reason === 'string')
            .map(item => ({ provider: item.provider.replace(/[\r\n]/g, ' ').slice(0, 48), reason: item.reason.replace(/[\r\n]/g, ' ').slice(0, 100),
              ...(Number.isFinite(item.retryAt)&&item.retryAt>0&&item.retryAt<=8640000000000000?{retryAt:item.retryAt}:{}) }));
          if (typeof diagnostic.shared === 'string') error.sharedDiagnostic = diagnostic.shared.replace(/[\r\n]/g, ' ').slice(0, 120);
        }
        throw error;
      }
      return data;
    }, signal, timeout);
  }
  function lookupWikipedia(topic, signal, timeout = 9000) {
    return withDeadline(async requestSignal => {
      const wiki = window.OMNI_WIKIPEDIA;
      const query = wiki.topic(topic);
      if (!query) {
        const error = Error('Enter a short public topic. Leave out private information, email addresses and links.');
        error.invalidTopic = true;
        throw error;
      }
      const response = await fetch(wiki.lookupUrl(query, true), {
        signal: requestSignal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: { 'Api-User-Agent': wiki.agent, Accept: 'application/json' },
      }).catch(error => {
        if (requestSignal.aborted) throw error;
        throw Error('Could not reach Wikipedia. Try again when connected.');
      });
      if (response.status === 429 || response.headers.has('retry-after')) {
        void response.body?.cancel().catch(() => {});
        const error = Error('Wikipedia asked us to wait before retrying. Saved references remain available.');
        error.status = 429;
        error.retryAfter = retrySeconds(response, {}) || 300;
        throw error;
      }
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw Error('Wikipedia is temporarily unavailable.');
      }
      const data = await wiki.readJSON(response, requestSignal).catch(error => {
        if (requestSignal.aborted) throw error;
        throw Error('Wikipedia returned an unreadable response.');
      });
      if (data.error) throw Error('Wikipedia is temporarily unavailable.');
      const sources = wiki.sources(data);
      if (!sources.length) throw Error('Wikipedia returned no matching excerpts.');
      return wiki.reply({ scope: 'wikipedia', retrievedAt: new Date().toISOString(), sources });
    }, signal, timeout);
  }
  function downloadImage(url, signal) {
    const maximum = 2250000;
    return withDeadline(async requestSignal => {
      const response = await fetch(url, { signal: requestSignal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
      const type = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
      if (!response.ok || !/^image\/(jpeg|png|webp)$/.test(type) || Number(response.headers.get('content-length')) > maximum) {
        void response.body?.cancel().catch(() => {});
        throw Error('The generated image was unavailable or exceeded the supported size.');
      }
      const reader = response.body?.getReader();
      if (!reader) throw Error('The generated image could not be downloaded.');
      const chunks = [];
      let size = 0;
      try {
        for (;;) {
          const {value,done} = await reader.read();
          if (done) break;
          size += value.length;
          if (size > maximum) throw Error('The generated image exceeded the supported size.');
          chunks.push(value);
        }
      } finally { void reader.cancel().catch(() => {}); }
      return new Blob(chunks, {type});
    }, signal, 20000);
  }
  function receipt(data) {
    return '<details class="response-details"><summary>Response details</summary><p>' + E(data.providerName || data.provider || 'AI provider') +
      ' · ' + E(data.model || 'model not reported') + (data.fallbackCount ? ' · ' + E(String(data.fallbackCount)) + ' fallback(s)' : '') +
      (data.attribution ? '<br>' + E(data.attribution) : '') + '</p>' +
      (data.reasoning?.mode==='careful'?'<p>Reasoning: '+E(data.reasoning.selfReviewed?'draft + local self-review':'draft; review skipped or incomplete')+'. Not independent fact-checking.</p>':'')+
      (Array.isArray(data.toolsUsed)&&data.toolsUsed.length?'<p>Used: '+E(data.toolsUsed.slice(0,5).join(', '))+'</p>':'')+
      (Array.isArray(data.warnings)?data.warnings.slice(0,2).map(w=>'<p>'+E(w)+'</p>').join(''):'')+'</details>';
  }
  const stateNames = { ready: 'Connected · ready to try', needs_key: 'API key needed', needs_binding: 'AI binding needed', paused: 'Paused',
    free_confirmation: 'Confirm free account', development_only: 'Development access only', budget_reached: 'App budget reached', cooldown: 'Waiting for service reset' };
  function render() {
    if (!catalog) return;
    if (catalog.localOnly) {
      const provider=catalog.providers?.[0];
      const ready=provider?.state==='ready';
      if(catalog.hosted){
        $('#poolSummary').textContent=ready?'Private host AI ready · '+(provider?.model||'host model'):'Host AI unavailable · contact the host operator.';
        $('#ownerSetup').hidden=true;$('#ownerUnlock').hidden=true;$('#ownerLock').hidden=true;
        $('#connectionList').textContent='Chat is processed on the OMNIFORGE host, not this phone. No Cloudflare or paid model API is configured. Conversations are saved in this browser.';
        return;
      }
      const desktop=!!document.querySelector('meta[name="omniforge-desktop-runtime"]');
      $('#poolSummary').textContent=ready
        ? 'On-device AI ready · '+(provider?.model||'local model')+' · no Cloudflare or paid API.'
        : desktop?'On-device AI not ready · select and install a model from the OMNIFORGE desktop menu. Local tools still work.'
          :'On-device AI not ready · run Ollama and install '+(provider?.model||'qwen2.5:0.5b')+'. Local tools still work.';
      $('#ownerSetup').hidden=true;$('#ownerUnlock').hidden=true;$('#ownerLock').hidden=true;
      $('#connectionList').textContent=ready
        ? 'MICHELLE is using a local model. Nothing is sent to a cloud AI provider.'
        : desktop?'Open the OMNIFORGE menu and choose AI model settings to install an offline model.'
          :'Run: ollama pull '+(provider?.model||'qwen2.5:0.5b')+' (once while online). Then start the local service.';
      return;
    }
    const chat = catalog.providers.filter(p => p.capabilities.includes('chat'));
    const ready = chat.filter(p => p.state === 'ready').length;
    const connected = chat.filter(p => ['ready', 'cooldown', 'budget_reached'].includes(p.state)).length;
    $('#poolSummary').textContent = ready
      ? 'Automatic AI routing · ' + ready + ' free chat service(s) ready now.'
      : connected ? 'Automatic AI routing · connected services are busy or at their free limits.'
        : 'Automatic AI routing · no free chat service is connected yet. The owner can manage connections below.';
    $('#ownerSetup').hidden = catalog.ownerSetup;
    $('#ownerUnlock').hidden = !!ownerToken;
    $('#ownerLock').hidden = !ownerToken;
    if (!ownerToken) {
      $('#connectionList').innerHTML = '<p class="muted">MICHELLE switches services automatically. Only the owner needs to configure individual API connections.</p>';
      return;
    }
    $('#connectionList').innerHTML = catalog.providers.map(p => {
      const usable = !!ownerToken;
      const usage = p.usage ? '<p class="muted">App reservations today: ' + p.usage.requestsDay + ' / ' + p.limits.requestsDay + ' calls · ' + p.usage.tokensDay.toLocaleString() + ' / ' + p.limits.tokensDay.toLocaleString() + ' tokens. Includes failed calls.</p>' : '';
      return '<details class="connection-card" data-connection="' + E(p.id) + '"><summary><strong>' + E(p.name) + '</strong><span class="connection-state ' + (p.state === 'ready' ? 'ready' : '') + '">' + E(stateNames[p.state] || p.state) + '</span></summary>' +
        '<p>' + E(p.note) + '</p><p class="muted">' + E(p.capabilities.join(' · ')) + (p.verifiedAt ? ' · Last real response: ' + E(new Date(p.verifiedAt).toLocaleString()) : ' · No successful live response recorded') + '</p>' +
        (p.retryAt ? '<p class="muted">Retry after ' + E(new Date(p.retryAt).toLocaleString()) + '</p>' : '') + usage +
        (p.signup ? '<a href="' + E(p.signup) + '" target="_blank" rel="noopener noreferrer">Provider account</a>' : '') +
        (usable ? '<label>Model<select class="connection-model">' + p.models.map(m => '<option value="' + E(m) + '"' + (m === p.model ? ' selected' : '') + '>' + E(m === 'catalog:turbo' ? 'Verified TURBO model from live catalog' : m) + '</option>').join('') + '</select></label>' +
          (p.id !== 'cloudflare' && !p.id.startsWith('pollinations') && !['ovh', 'horde-image'].includes(p.id) ? '<label>API key (leave blank to keep current key)<input class="connection-key" type="password" autocomplete="off" spellcheck="false" placeholder="' + (p.hasKey ? 'Key already stored securely' : 'Paste your provider key here') + '"></label><label class="switch"><input class="connection-free" type="checkbox"' + (p.freeConfirmed ? ' checked' : '') + '>This account has a free allowance; paid billing and automatic top-ups are disabled.</label>' : '') +
          '<label class="switch"><input class="connection-enabled" type="checkbox"' + (p.enabled ? ' checked' : '') + '>Include in MICHELLE Auto</label><div class="field-actions"><button type="button" data-save-connection="' + E(p.id) + '">Save connection</button>' +
          (p.capabilities.includes('chat') ? '<button type="button" data-test-connection="' + E(p.id) + '">Test one real reply</button>' : '') +
          (p.hasKey && !['cloudflare','pollinations','pollinations-image','ovh','horde-image'].includes(p.id) ? '<button type="button" data-remove-connection="' + E(p.id) + '">Disconnect</button>' : '') + '</div>' : '<p class="muted">Unlock owner access to manage this connection.</p>') + '</details>';
    }).join('') + '<details class="connection-card"><summary>Other researched services</summary>' + catalog.parked.map(p => '<p><strong>' + E(p.name) + '</strong> · ' + E(p.note) + '</p>').join('') + '</details>';
  }
  async function refresh() {
    try {
      catalog = await request(ownerToken ? '/api/admin/providers' : '/api/providers', { owner: !!ownerToken, timeout: 12000 });
      render(); return catalog;
    } catch (error) { $('#poolSummary').textContent = error.message; throw error; }
  }
  async function mount() {
    $('#refreshConnections').onclick = () => refresh().catch(showError);
    $('#unlockOwner').onclick = async () => {
      ownerToken = $('#ownerToken').value;
      try { await refresh(); $('#ownerToken').value = ''; $('#connectionNotice').textContent = 'Owner access unlocked for this tab. Keys are encrypted on the server.'; }
      catch (error) { ownerToken = ''; showError(error); }
    };
    $('#ownerLock').onclick = () => { ownerToken = ''; $('#ownerToken').value = ''; refresh().catch(showError); };
    $('#generateOwnerToken').onclick = () => {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      $('#newOwnerToken').value = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      $('#newOwnerToken').hidden = false; $('#copyOwnerToken').hidden = false;
    };
    $('#copyOwnerToken').onclick = async () => {
      try { await navigator.clipboard.writeText($('#newOwnerToken').value); $('#connectionNotice').textContent = 'Copied. Save it as the MIKEE_ADMIN_TOKEN Worker secret, then use it to unlock Connections.'; }
      catch { $('#newOwnerToken').select(); $('#connectionNotice').textContent = 'Select and copy the generated token.'; }
    };
    $('#connectionList').onclick = async event => {
      const button = event.target.closest('button'); if (!button) return;
      const id = button.dataset.saveConnection || button.dataset.removeConnection || button.dataset.testConnection;
      if (!id || !ownerToken) return;
      const card = button.closest('[data-connection]'), keyInput = card.querySelector('.connection-key');
      button.disabled = true; $('#connectionNotice').textContent = 'Working…';
      try {
        if (button.dataset.testConnection) {
          const reply = await request('/api/chat', { owner: true, body: { message: 'Say Ready in one short sentence.', provider: id } });
          $('#connectionNotice').textContent = 'Real response verified from ' + reply.providerName + ': ' + reply.reply;
        } else {
          await request('/api/admin/providers', { method: 'PUT', owner: true, body: {
            id, enabled: button.dataset.removeConnection ? false : card.querySelector('.connection-enabled').checked,
            freeConfirmed: card.querySelector('.connection-free')?.checked ?? true,
            model: card.querySelector('.connection-model').value,
            ...(keyInput?.value ? { key: keyInput.value.trim() } : {}), removeKey: !!button.dataset.removeConnection
          } });
          $('#connectionNotice').textContent = button.dataset.removeConnection ? 'Connection paused and its stored key removed. Usage counters are retained.' : 'Connection saved. Use “Test one real reply” to verify access.';
        }
        await refresh();
      } catch (error) { showError(error); }
      finally { if (keyInput) keyInput.value = ''; button.disabled = false; }
    };
    await refresh().catch(() => {});
  }
  function showError(error) { $('#connectionNotice').textContent = error.message || 'Connection action failed.'; }
  window.MIKEE_POOL = { request, lookupWikipedia, downloadImage, receipt, mount, refresh, catalog: () => catalog };
})();
