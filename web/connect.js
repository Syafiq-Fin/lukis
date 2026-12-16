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
  const names = { codex: 'Codex', claude: 'Claude', code: 'Claude Code', mcp: 'Other MCP' };
  const btn = $('connectAI');
  const showing = () => $('modal').open && $('aiPanel');
  const valid = (s) => s === session && s.socket.readyState === 1 && Date.now() < s.expiresAt;
  const url = location.origin + '/mcp';
  const localServer = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const serverName = localServer ? 'lukis-studio' : 'lukis-web';
  const codexSetup = 'codex mcp add ' + serverName + ' --url ' + url;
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
    s.stopDraft?.();
    clearTimeout(s.timeout);
    s.cancel?.();
    s.socket.close();
    if (s.cursor) $('modal').removeEventListener('close',s.cursor.welcome);
    s.cursor?.remove();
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
    const s = { cap, scope, client, socket, revision: uuid(), status: 'shared',
      shareBrand: !!$('aiShareKit')?.checked, catalogue: scope==='product' && !!$('aiCatalogue')?.checked };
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
          s.cursor = agentPresence(s.client === 'mcp' ? 'mcp' : s.client === 'codex' ? 'codex' : 'claude', () => s.pending ? review(s) : menu());
          // An OAuth approval can land while setup still covers the canvas.
          if ($('modal').open) $('modal').addEventListener('close',s.cursor.welcome,{once:true});
          else s.cursor.welcome();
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
        if (!s.busy) s.cursor.idle();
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
      s.cursor.point(s.cap.snapshot);
      return { data: { ...s.cap.snapshot, revision: s.revision, brand_kit: s.shareBrand, catalogue: s.catalogue } };
    }
    if (!s.read) throw Error('Read the shared design with lukis_get_selection first.');
    if (s.pending) throw Error('Wait until the designer applies or discards the pending changes.');
    if (s.busy) throw Error('Wait for the active preview to finish.');
    if (name !== 'lukis_preview' && name !== 'lukis_propose') {
      s.busy = true;
      const cap = s.cap, prior = s.preview;
      const drawing = !['lukis_search_assets', 'lukis_get_brand_kit'].includes(name);
      try {
        if (drawing) {
          s.stopDraft?.();
          s.cursor.working(cap.snapshot, 90000, name === 'lukis_critique_design' ? 'Checking' : 'Designing');
        }
        const result = await studioTool(s, name, args, names[s.client]);
        current(s);
        if (s.cap !== cap) throw Error('The shared version changed. Read the design again.');
        if (prior !== s.preview && s.preview?.plan?.items?.length)
          s.stopDraft = studioLivePreview(s.preview.plan, names[s.client]);
        return result;
      } finally {
        if (drawing) s.cursor.idle();
        s.busy = false;
      }
    }
    if (name === 'lukis_preview') {
      s.stopDraft?.();
      if (args.revision !== s.revision) throw Error('Stale revision. Read the design again.');
      s.busy = true;
      s.preview = null;
      try {
        const cap = s.cap;
        const active = s.cursor.working(cap.snapshot, 90000, 'Previewing');
        const plan = await cap.prepare(args.changes);
        current(s);
        if (cap !== s.cap) throw Error('The shared page changed. Read it again.');
        if (active?.()) {
          s.cursor.working(cap.snapshot, 1550, 'Previewing');
          s.cursor.point(cap.snapshot, args.changes);
        }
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
    s.cursor.pending(true);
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
      s.stopDraft?.();
      s.cancel = s.pending.plan.review(
        () => {
          s.cancel = null;
          s.pending = null;
          s.cursor.pending(false);
          s.status = 'applied';
          s.preview = null;
          // Never silently widen the grant. The user can renew it in this tab.
          badge();
        },
        () => {
          s.cancel = null;
          s.pending = null;
          s.cursor.pending(false);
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
      s.stopDraft?.();
      const cap = aiCapture(s.scope);
      if (cap.snapshot.design !== s.cap.snapshot.design)
        throw Error('Return to the shared design or disconnect to share another.');
      s.cursor.pending(false);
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
  // Use the editor's local artwork cache. Choosing a scope never opens a connection.
  function showArtboards() {
    const strip = $('aiArtboards');
    const active = board();
    if (!active) {
      strip.textContent = key();
      return;
    }
    const pages = aiPageIds(scope);
    const title = document.createElement('strong');
    title.textContent = scope === 'page' ? boardTitle(active) : active.p.sku + ' · 6 versions';
    const info = document.createElement('span');
    info.textContent = scope === 'page'
      ? cap(size) + ' · 1080 × ' + active.h
      : 'English and Malay · 3 sizes each';
    const caption = document.createElement('div');
    caption.append(title, info);
    strip.append(caption);
    const images = document.createElement('div');
    images.className = 'aiArt';
    try {
      for (const id of pages) {
        const page = boardMap.get(id);
        const image = new Image();
        image.alt = id;
        image.src = mini(page);
        images.append(image);
      }
      strip.prepend(images);
    } catch {
      // A missing preview must leave the scope and page names readable.
      info.textContent = pages.join(', ');
    }
  }
  function menu(message = '') {
    if (!session && canvasInvites.active()) return canvasInvites.menu();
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
        '<button id="chatInvite" class="border aiWide">' + icon('pointer') + 'Invite a chat with a prompt</button>' +
        '<section><b>Share from this canvas</b>' +
          (independent
            ? '<p>Only this page will be shared.</p>'
            : '<div class="aiChoices">' +
              option('aiPage', 'page', scope, 'This page') +
              option('aiProduct', 'product', scope, 'All 6 versions') +
              '</div>') +
          '<div class="aiScope" id="aiArtboards"></div><p>' +
          (scope === 'page'
            ? 'Allow changes to colours, positions and unlinked text on this page.'
            : 'A price change affects all six versions. Text edits affect three sizes in one language.') +
          '</p></section>' +
          '<div class="studioGrants">' +
          '<label><input type="checkbox" id="aiShareKit">Share Brand Kit styles, names and text variables</label>' +
          (scope === 'product' ? '<label><input type="checkbox" id="aiCatalogue">Allow local drafts for all '+doc.products.length+' products</label>' : '') +
          '</div><section><b>Choose an assistant</b><div class="aiChoices aiClientChoices">' +
          Object.keys(names)
            .map((k) => option('ai-' + k, k, client, names[k]))
            .join('') +
          '</div></section>' +
          '<p>' +
          names[client] +
          ' can see the active design and request new drafts for 30 minutes. Catalogue drafts stay local. Review every change before applying.</p>' +
          '<button class="primary aiWide" id="aiStart">' +
          icon('link') +
          'Get pairing code</button>',
      );
      $('chatInvite').onclick = () => canvasInvites.menu();
      showArtboards();
      const choose = (id) => {
        menu();
        $(id).focus({ preventScroll: true });
      };
      for (const k of Object.keys(names))
        $('ai-' + k).onclick = () => {
          client = k;
          choose('ai-' + k);
        };
      if (!independent) {
        $('aiPage').onclick = () => {
          scope = 'page';
          choose('aiPage');
        };
        $('aiProduct').onclick = () => {
          scope = 'product';
          choose('aiProduct');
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
      (s.shareBrand ? ' · Brand Kit' : '') + (s.catalogue ? ' · Catalogue drafts' : '') +
      '</span></div>';
    const footer =
      '<div class="aiBottom"><span>Keep this tab open</span><button class="border" id="aiDisconnect">' +
      (s.authorized ? 'Disconnect' : 'Cancel pairing') +
      '</button></div>';
    if (!s.authorized) {
      const web = s.client === 'claude',
        cli = s.client === 'code' ? 'claude' : 'codex', generic = s.client === 'mcp';
      const setup =
        web || cli === 'codex'
          ? url
          : 'claude mcp add --transport http ' + serverName + ' ' + url + '\nclaude mcp login ' + serverName;
      open(
        title +
          (!s.pair
            ? '<p role="status">Preparing a private session…</p>'
            : '<section><b>1. Add Lukis to ' +
              names[s.client] +
              '</b>' +
              (web && localServer
                ? '<p>Claude web cannot reach this private address. Cancel pairing and select Claude Code on this computer, or use an HTTPS deployment for Claude web.</p>'
                : web ? '<p>Open <a target="_blank" rel="noopener noreferrer" href="https://claude.ai/customize/connectors">Claude connectors ↗</a> and add a custom connector. Choose OAuth and Automatic registration (DCR).</p>'
                : generic ? '<p>Add this Streamable HTTP endpoint in an MCP client with OAuth and a local callback. Connect, then approve the pairing in Lukis.</p>'
                : cli === 'codex'
                  ? '<p>In the desktop app, open Settings → MCP servers → Add server. Select Streamable HTTP, add this URL, then choose Authenticate.</p>'
                  : '<p>Run this in Terminal. Already added Lukis? Run <code>' +
                    cli +
                    ' mcp login ' + serverName + '</code> to pair again.</p>') +
              block('aiSetup', setup, web || cli === 'codex' ? 'Copy URL' : 'Copy') +
              (!web && !generic && cli === 'codex'
                ? '<details><summary>Use Codex CLI</summary>' +
                  block('aiTerminal', codexSetup, 'Copy') +
                  '<p>To pair again, run <code>codex mcp login ' + serverName + '</code>.</p></details>'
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
        if ($('aiTerminal')) copy('aiTerminal', codexSetup, 'Copy');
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
              ? '<p>' + (s.pending.plan.exportOnly ? 'Review the requested local download.' :
                s.pending.plan.mode === 'create' ? 'Choose from '+s.pending.plan.items.length+' editable options.' :
                s.pending.plan.mode === 'campaign' ? esc(s.pending.plan.summary) :
                'Review proposed changes to '+s.pending.plan.changed.length+' design(s).') +
                '</p><button id="aiReview" class="primary aiWide">Review changes</button>'
              : '<section><b>Try this in ' +
                names[s.client] +
                '</b>' +
                block('aiPrompt', prompt, 'Copy prompt') +
                block('aiCreatePrompt','Use Lukis to make three poster directions for Kopi Pagi, RM 6.90. Add the call to action “Order now”. Inspect the images, check legibility and propose the designs for my review.', 'Copy brief') +
                '</section><p>Ask for a proposal and check it here before applying.</p>') +
          footer,
      );
      if ($('aiRenew')) $('aiRenew').onclick = () => renew(s);
      if ($('aiReview')) $('aiReview').onclick = () => review(s);
      if ($('aiPrompt')) copy('aiPrompt', prompt, 'Copy prompt');
      if ($('aiCreatePrompt')) copy('aiCreatePrompt',$('aiCreatePromptText').textContent,'Copy brief');
    }
    $('aiDisconnect').onclick = () => clear(s, 'Sharing stopped.');
  }
  btn.onclick = () => menu();
  addEventListener('pagehide', () => {
    if (session) clear(session);
  });
  return menu;
})();
