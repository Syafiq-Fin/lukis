// The owner of this tab controls each share. No project, bearer token or
// pairing credential is placed in a URL or persisted by the editor.
const connectAI = (() => {
  let session = null,
    client = 'codex',
    scope = 'page';
  const uuid = () => crypto.randomUUID();
  const online =
    location.protocol === 'https:' ||
    (['127.0.0.1', 'localhost'].includes(location.hostname) && location.protocol === 'http:');
  const names = { codex: 'Codex', claude: 'Claude', code: 'Claude Code' };
  const btn = $('connectAI');
  const showing = () => $('modal').open && $('aiPanel');
  const valid = (s) => s === session && s.socket.readyState === 1 && Date.now() < s.expiresAt;
  const url = location.origin + '/mcp';
  const promptText = (s) =>
    'Use Lukis Web to read ' +
    s.cap.snapshot.design +
    '. ' +
    (s.scope === 'product'
      ? 'Preview the price at RM 10.90 across this product’s six designs.'
      : 'Preview a new background colour for this page only.') +
    ' Show the preview and send it to Lukis for my review.';
  function badge() {
    const s = session;
    const text = s?.pending
      ? 'Review AI'
      : s?.read
        ? 'Connected'
        : s?.authorized
          ? 'Paired'
          : s
            ? 'Pairing'
            : 'Connect AI';
    btn.querySelector('span').textContent = text;
    btn.setAttribute('aria-label', text);
    btn.title = s ? 'Connect AI · ' + text + ' · Manage or disconnect' : 'Connect AI';
    btn.classList.toggle('live', !!s?.authorized);
    btn.classList.toggle('waiting', !!s?.pending);
  }
  function clear(s, message) {
    if (s !== session) return;
    session = null;
    clearTimeout(s.timeout);
    s.cancel?.();
    s.socket.close();
    badge();
    if (showing()) menu(message);
    if (message) toast(message);
  }
  function deadline(s, time) {
    s.expiresAt = time;
    clearTimeout(s.timeout);
    s.timeout = setTimeout(
      () => clear(s, 'Sharing expired. Start a new session to reconnect.'),
      Math.max(0, time - Date.now()),
    );
  }
  function copy(id, value, noun) {
    const b = $(id);
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        b.textContent = 'Copied';
        setTimeout(() => {
          b.textContent = noun;
        }, 1700);
      } catch {
        const el = b.previousElementSibling;
        if (el) {
          const range = document.createRange();
          range.selectNodeContents(el);
          const selection = getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        b.textContent = 'Select and copy';
      }
    };
  }
  function start() {
    if (session || !online) return;
    let cap;
    try {
      cap = aiCapture(scope);
    } catch (e) {
      menu(e.message);
      return;
    }
    const u = new URL('/api/ai/link', location.origin);
    u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    u.searchParams.set('kind', client === 'claude' ? 'claude' : 'native');
    let socket;
    try {
      socket = new WebSocket(u);
    } catch {
      menu('Open the hosted editor to pair with an assistant.');
      return;
    }
    const s = { cap, scope, client, socket, revision: uuid(), status: 'shared' };
    session = s;
    deadline(s, Date.now() + 16000);
    badge();
    menu();
    socket.onclose = () => clear(s, 'Connection closed. Reconnect to share again.');
    socket.onerror = () => clear(s, 'Could not reach Lukis. Check your connection and retry.');
    socket.onmessage = async (event) => {
      if (!valid(s)) return;
      let req;
      try {
        req = JSON.parse(event.data);
      } catch {
        return;
      }
      if (req.type === 'pair' || req.type === 'authorized') {
        if (req.type === 'pair') s.pair = req.pair;
        else {
          s.authorized = true;
          s.pair = null;
        }
        deadline(s, req.expiresAt);
        badge();
        if (showing()) menu();
        return;
      }
      if (!s.authorized || req.type !== 'tool') return;
      const send = (body) => {
        if (valid(s)) socket.send(JSON.stringify({ id: req.id, ...body }));
      };
      try {
        const result = await run(s, req);
        send(result);
      } catch (e) {
        send({ error: e.message || 'The editor could not prepare that request.' });
      }
    };
  }
  function redraw() {
    badge();
    if (showing()) menu();
  }
  function current(s) {
    if (!valid(s) || !s.cap.isCurrent())
      throw Error('The design changed. Ask the designer to share the current version in Lukis.');
  }
  async function run(s, { name, args }) {
    if (name === 'lukis_status')
      return {
        data: {
          status: s.pending ? 'pending' : s.status,
          current: s.cap.isCurrent(),
          expires_at: new Date(s.expiresAt).toISOString(),
        },
      };
    current(s);
    if (name === 'lukis_get_selection') {
      if (!s.read) {
        s.read = true;
        redraw();
      }
      return { data: { ...s.cap.snapshot, revision: s.revision } };
    }
    if (!s.read) throw Error('Read the shared design with lukis_get_selection first.');
    if (s.pending) throw Error('Wait until the designer applies or discards the pending changes.');
    if (s.busy) throw Error('Wait for the active preview to finish.');
    if (name === 'lukis_preview') {
      if (args.revision !== s.revision) throw Error('Stale revision. Read the design again.');
      s.busy = true;
      s.preview = null;
      try {
        const cap = s.cap;
        const plan = await cap.prepare(args.changes);
        current(s);
        if (cap !== s.cap) throw Error('The shared page changed. Read it again.');
        const id = plan.changed.length ? uuid() : null;
        if (id) s.preview = { id, plan };
        return {
          data: {
            preview_id: id,
            revision: s.revision,
            changed: plan.changed,
            cleared: plan.cleared,
          },
          png: plan.png,
        };
      } finally {
        s.busy = false;
      }
    }
    if (name !== 'lukis_propose' || !s.preview || args.preview_id !== s.preview.id)
      throw Error('Preview the change again and use its latest preview_id.');
    s.pending = s.preview;
    s.preview = null;
    redraw();
    toast('New proposal · Select Review AI to compare');
    return {
      data: {
        status: 'pending',
        message: 'Review in the Lukis editor. Waiting for designer approval.',
      },
    };
  }
  function review(s) {
    try {
      current(s);
      s.cancel = s.pending.plan.review(
        () => {
          s.cancel = null;
          s.pending = null;
          s.status = 'applied';
          s.preview = null;
          // Never silently widen the grant. The user can renew it in this tab.
          badge();
        },
        () => {
          s.cancel = null;
          s.pending = null;
          s.status = 'discarded';
          badge();
        },
        () => valid(s),
      );
    } catch (e) {
      menu(e.message);
    }
  }
  function renew(s) {
    if (!valid(s)) return;
    try {
      const cap = aiCapture(s.scope);
      if (cap.snapshot.design !== s.cap.snapshot.design)
        throw Error('Return to the shared design or disconnect to share another.');
      Object.assign(s, {
        cap,
        revision: uuid(),
        pending: null,
        preview: null,
        status: 'shared',
        read: false,
      });
      redraw();
    } catch (e) {
      menu(e.message);
    }
  }
  const option = (id, value, current, label) =>
    '<button id="' +
    id +
    '" type="button" aria-pressed="' +
    (value === current) +
    '">' +
    label +
    '</button>';
  const block = (id, value, noun) =>
    '<div class="aiCopy"><code id="' +
    id +
    'Text">' +
    esc(value) +
    '</code><button id="' +
    id +
    '" class="border">' +
    noun +
    '</button></div>';
  function menu(message = '') {
    if (typeof message !== 'string') message = '';
    const s = session;
    if (!s && row().independent) scope = 'page';
    const open = (body) => {
      dialog(
        'Connect AI',
        '<div id="aiPanel" data-state="' +
          (!s
            ? 'choose'
            : s.pending
              ? 'pending'
              : s.read
                ? 'connected'
                : s.authorized
                  ? 'authorized'
                  : 'pairing') +
          '">' +
          (message ? '<p role="alert" class="danger">' + esc(message) + '</p>' : '') +
          body +
          '</div>',
      );
      $('modal').scrollTop = 0;
    };
    if (!online) {
      open(
        '<p>This copy runs offline. Save your project as a .lukis file, then open it in the web editor to connect an assistant. You can also use the local MCP server with a saved file.</p><a class="aiAction" href="https://lukis.io/editor#connect" target="_blank" rel="noopener noreferrer">Open Lukis online ↗</a>',
      );
      return;
    }
    if (!s) {
      const independent = row().independent;
      open(
        '<section><b>Choose an assistant</b><div class="aiChoices">' +
          Object.keys(names)
            .map((k) => option('ai-' + k, k, client, names[k]))
            .join('') +
          '</div></section>' +
          '<section><b>Share from this canvas</b><div class="aiScope"><strong>' +
          esc(key()) +
          '</strong>' +
          (independent
            ? '<span>Just this page</span>'
            : '<div class="aiChoices">' +
              option('aiPage', 'page', scope, 'This page') +
              option('aiProduct', 'product', scope, 'All 6 versions') +
              '</div>') +
          '<p>' +
          (scope === 'page'
            ? 'Allow colour, position and unlinked text changes on this page.'
            : 'Allow linked price changes across six designs and copy edits across three sizes per language.') +
          '</p></div></section>' +
          '<p>' +
          names[client] +
          ' can read layer details, text and rendered previews for 30 minutes. Original files stay in this tab. You review each proposal before it changes the canvas.</p>' +
          '<button class="primary aiWide" id="aiStart">' +
          icon('link') +
          'Get pairing code</button>',
      );
      for (const k of Object.keys(names))
        $('ai-' + k).onclick = () => {
          client = k;
          menu();
        };
      if (!independent) {
        $('aiPage').onclick = () => {
          scope = 'page';
          menu();
        };
        $('aiProduct').onclick = () => {
          scope = 'product';
          menu();
        };
      }
      $('aiStart').onclick = start;
      return;
    }
    const title =
      '<div class="aiTitle"><b>' +
      esc(names[s.client]) +
      '</b><span>' +
      esc(s.cap.snapshot.design) +
      ' · ' +
      (s.scope === 'page' ? '1 page' : '6 versions') +
      '</span></div>';
    const footer =
      '<div class="aiBottom"><span>Keep this tab open</span><button class="border" id="aiDisconnect">' +
      (s.authorized ? 'Disconnect' : 'Cancel pairing') +
      '</button></div>';
    if (!s.authorized) {
      const web = s.client === 'claude',
        cli = s.client === 'code' ? 'claude' : 'codex';
      const setup =
        web || cli === 'codex'
          ? url
          : 'claude mcp add --transport http lukis-web ' + url + '\nclaude mcp login lukis-web';
      open(
        title +
          (!s.pair
            ? '<p role="status">Preparing a private session…</p>'
            : '<section><b>1. Add Lukis to ' +
              names[s.client] +
              '</b>' +
              (web
                ? '<p>Open <a target="_blank" rel="noopener noreferrer" href="https://claude.ai/customize/connectors">Claude connectors ↗</a> and add a custom connector. Choose OAuth and Automatic registration (DCR).</p>'
                : cli === 'codex'
                  ? '<p>In the desktop app, open Settings → MCP servers → Add server. Select Streamable HTTP, add this URL, then choose Authenticate.</p>'
                  : '<p>Run this in Terminal. Already added Lukis? Run <code>' +
                    cli +
                    ' mcp login lukis-web</code> to pair again.</p>') +
              block('aiSetup', setup, web || cli === 'codex' ? 'Copy URL' : 'Copy') +
              (!web && cli === 'codex'
                ? '<details><summary>Use Codex CLI</summary>' +
                  block('aiTerminal', 'codex mcp add lukis-web --url ' + url, 'Copy') +
                  '<p>To pair again, run <code>codex mcp login lukis-web</code>.</p></details>'
                : '') +
              '</section>' +
              '<section><b>2. Authorize on Lukis</b><div class="aiCopy aiCode"><code id="aiPair">' +
              s.pair.match(/.{4}/g).join('-') +
              '</code><button id="aiCopyPair" class="border">Copy code</button></div>' +
              '<p>Enter this code only on the Lukis approval page. Never paste it into a chat. It expires in 5 minutes.</p></section>') +
          footer,
      );
      if (s.pair) {
        copy('aiSetup', setup, web || cli === 'codex' ? 'Copy URL' : 'Copy');
        if ($('aiTerminal')) copy('aiTerminal', 'codex mcp add lukis-web --url ' + url, 'Copy');
        copy('aiCopyPair', s.pair, 'Copy code');
      }
    } else {
      const stale = !s.cap.isCurrent();
      const time = new Date(s.expiresAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const prompt = promptText(s);
      open(
        title +
          '<p role="status" class="aiState">' +
          (s.read ? 'Connected' : 'Paired · Waiting for the first design request') +
          ' · Until ' +
          esc(time) +
          '</p>' +
          (stale
            ? '<p>The canvas has changed. New requests are paused. Share the updated version to keep working on this page.</p><button class="primary aiWide" id="aiRenew">Share current version</button>'
            : s.pending
              ? '<p>Your assistant proposed changes to ' +
                s.pending.plan.changed.length +
                (s.pending.plan.changed.length === 1 ? ' design.' : ' designs.') +
                ' Compare both versions before applying.</p><button id="aiReview" class="primary aiWide">Review changes</button>'
              : '<section><b>Try this in ' +
                names[s.client] +
                '</b>' +
                block('aiPrompt', prompt, 'Copy prompt') +
                '</section><p>Ask for a proposal and check it here before applying.</p>') +
          footer,
      );
      if ($('aiRenew')) $('aiRenew').onclick = () => renew(s);
      if ($('aiReview')) $('aiReview').onclick = () => review(s);
      if ($('aiPrompt')) copy('aiPrompt', prompt, 'Copy prompt');
    }
    $('aiDisconnect').onclick = () => clear(s, 'Sharing stopped.');
  }
  btn.onclick = () => menu();
  addEventListener('pagehide', () => {
    if (session) clear(session);
  });
  return menu;
})();
