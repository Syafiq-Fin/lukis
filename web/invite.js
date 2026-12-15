// One short-lived channel per chat. Each has its own review queue, page
// snapshot, approval and expiry. Nothing about a connection is autosaved.
const canvasInvites = (() => {
  const guests = new Map();
  const names = { codex: 'Codex', claude: 'Claude Code' };
  const uuid = () => crypto.randomUUID();
  const button = $('connectAI');
  const open = (id) => ($('modal').open ? $(id) : null);
  const connected = (s) =>
    guests.get(s.agent) === s &&
    s.authorized &&
    s.socket.readyState === WebSocket.OPEN &&
    Date.now() < s.expiresAt;
  const all = () => [...guests.values()];
  const busy = () =>
    $('colourPicker')?.open ||
    inlineSession ||
    pull ||
    hitDrag ||
    document.activeElement?.matches('input,textarea,[contenteditable=true]');
  function badge() {
    const n = all().filter((g) => g.authorized).length;
    const text = all().some((g) => g.check)
      ? 'Approve AI'
      : all().some((g) => g.pending)
        ? 'Review AI'
        : all().some((g) => !g.authorized)
          ? 'Inviting'
          : n === 2
            ? '2 chats'
            : n
              ? '1 chat'
              : 'Connect AI';
    button.querySelector('span').textContent = text;
    button.classList.toggle('live', !!n);
    button.classList.toggle(
      'waiting',
      all().some((g) => g.check || g.pending),
    );
    button.title = n ? text + ' · Manage chats' : text;
    button.setAttribute('aria-label', text);
  }
  function end(s, message) {
    if (guests.get(s.agent) !== s) return;
    guests.delete(s.agent);
    clearTimeout(s.timer);
    s.socket.close();
    s.cursor?.remove();
    s.cancel?.();
    if (open('chatReview')?.dataset.agent === s.agent) closeDialog();
    badge();
    if (open('invitePanel')) menu(message);
    else if (message) toast(message);
  }
  function deadline(s, time) {
    s.expiresAt = time;
    clearTimeout(s.timer);
    s.timer = setTimeout(
      () => end(s, names[s.agent] + ' invitation expired. Invite again to reconnect.'),
      Math.max(0, time - Date.now()),
    );
  }
  function share(s) {
    const cap = aiCapture('page');
    s.cursor?.idle();
    Object.assign(s, { cap, revision: uuid(), preview: null, read: false });
  }
  function start(agent, id = uuid(), copied = false) {
    if (guests.has(agent) || !Object.hasOwn(names, agent)) return;
    const url = new URL('/api/ai/invite/' + id, location.origin);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('agent', agent);
    let socket;
    try {
      socket = new WebSocket(url);
    } catch {
      return menu('Could not open a private channel. Please try again.');
    }
    const s = { agent, id, copied, socket, status: 'authorized' };
    guests.set(agent, s);
    deadline(s, Date.now() + 16000);
    badge();
    menu();
    socket.onclose = () => end(s, 'Connection closed. Invite the chat again.');
    socket.onerror = () => end(s, 'Lukis couldn’t connect. Check your network and try again.');
    socket.onmessage = async (event) => {
      if (guests.get(agent) !== s || Date.now() >= s.expiresAt) return;
      let req;
      try {
        req = JSON.parse(event.data);
      } catch {
        return;
      }
      if (req.type === 'waiting') {
        deadline(s, req.expiresAt);
        s.waiting = true;
        if (open('invitePanel')) menu();
      } else if (
        req.type === 'request' &&
        s.waiting &&
        !s.authorized &&
        /^\d{6}$/.test(req.check)
      ) {
        s.check = req.check;
        badge();
        if (open('invitePanel') || (!$('modal').open && !busy())) menu();
        else toast(names[agent] + ' is asking to join. Open Approve AI.');
      } else if (req.type === 'authorized' && s.allowing && !s.authorized) {
        deadline(s, req.expiresAt);
        s.authorized = true;
        s.check = null;
        s.cursor = agentPresence(agent, () => (s.pending ? review(s) : menu()));
        if (open('invitePanel')) closeDialog();
        badge();
        s.cursor.welcome();
      } else if (req.type === 'tool' && connected(s)) {
        let reply;
        try {
          reply = await tool(s, req.name, req.args);
        } catch (e) {
          if (!s.busy) s.cursor.idle();
          reply = { error: e.message || 'Unable to prepare this request.' };
        }
        if (connected(s)) socket.send(JSON.stringify({ id: req.id, ...reply }));
      }
    };
  }
  function current(s) {
    if (!connected(s) || !s.cap?.isCurrent())
      throw Error('Ask the designer to share the active page with your chat in Lukis.');
  }
  async function tool(s, name, args) {
    if (name === 'status')
      return {
        data: {
          status: s.pending ? 'pending' : s.status,
          page_shared: !!s.cap?.isCurrent(),
          expires_at: new Date(s.expiresAt).toISOString(),
        },
      };
    if (name === 'idle') {
      s.cursor.idle();
      return { data: { activity: 'idle' } };
    }
    if (name === 'working') {
      if (s.pending || s.busy) throw Error('Wait for the current review or preview.');
      if (args.target === 'page') current(s);
      else if (args.target !== 'draft') throw Error('Choose page or draft.');
      s.cursor.working(args.target === 'page' ? s.cap.snapshot : null);
      return { data: { activity: args.target } };
    }
    if (name === 'read') {
      current(s);
      s.read = true;
      s.cursor.point(s.cap.snapshot);
      return { data: { ...s.cap.snapshot, revision: s.revision } };
    }
    if (s.pending || s.busy) throw Error('Wait for the current review or preview to finish.');
    if (name === 'create') {
      const draft = aiCreateDraft(args);
      s.preview = null;
      s.pending = { draft };
      s.cursor.pending(true);
      badge();
      // Leave an in-progress edit, another agent's review or another dialog alone.
      if (!$('modal').open && !busy()) review(s);
      else if (open('invitePanel')) menu();
      else toast(names[s.agent] + ' sent a draft. Open Review AI.');
      return { data: { status: 'pending', designs: draft.scenes.length } };
    }
    current(s);
    if (!s.read) throw Error('Read this page first.');
    if (name === 'preview') {
      if (args.revision !== s.revision) throw Error('Stale revision. Read the page again.');
      const cap = s.cap;
      s.busy = true;
      s.preview = null;
      try {
        const active = s.cursor.working(cap.snapshot, 90000, 'Previewing');
        const plan = await cap.prepare(args.changes);
        current(s);
        if (s.cap !== cap) throw Error('Page changed. Read it again.');
        const id = plan.changed.length ? uuid() : null;
        if (id) s.preview = { id, plan };
        if (active?.()) {
          s.cursor.working(cap.snapshot, 1550, 'Previewing');
          s.cursor.point(cap.snapshot, args.changes);
        }
        return {
          data: {
            preview_id: id,
            changed: plan.changed,
            cleared: plan.cleared,
          },
          png: plan.png,
        };
      } finally {
        s.busy = false;
      }
    }
    if (name !== 'propose' || !s.preview || s.preview.id !== args.preview_id)
      throw Error('Send the latest preview_id.');
    s.pending = s.preview;
    s.cursor.pending(true);
    s.preview = null;
    badge();
    if (open('invitePanel')) menu();
    else toast(names[s.agent] + ' proposed an edit. Open Review AI.');
    return { data: { status: 'pending' } };
  }
  function finish(s, applied) {
    s.pending = null;
    s.cursor.pending(false);
    s.cancel = null;
    s.status = applied ? 'applied' : 'discarded';
    badge();
    if (open('invitePanel')) menu();
    if (all().some((g) => g.pending)) toast('Another proposal is waiting in Review AI.');
  }
  function review(s) {
    if (!connected(s) || !s.pending) return;
    const { draft, plan } = s.pending;
    if (plan) {
      try {
        current(s);
        s.cancel = plan.review(
          () => finish(s, true),
          () => finish(s, false),
          () => connected(s),
        );
      } catch (e) {
        menu(e.message);
      }
      return;
    }
    const count = draft.scenes.length;
    const noun = count === 1 ? 'design' : 'designs';
    dialog(
      names[s.agent] + ' sent ' + count + ' ' + noun,
      '<section id="chatReview" data-agent="' +
        s.agent +
        '">' +
        '<div class="draftStage">' +
        draft.scenes
          .map(
            ({ name, scene }) =>
              '<figure><figcaption>' +
              esc(name) +
              '</figcaption><div class="draftCanvas">' +
              render(scene) +
              '</div></figure>',
          )
          .join('') +
        '</div>' +
        '<p class="danger" id="draftError" role="alert"></p>' +
        '<div class="draftBar"><p>Add as editable artboards. Undo removes this group.</p>' +
        '<button class="border" id="dropDraft">Discard</button><button id="addDraft" class="primary">Add to canvas</button></div></section>',
    );
    $('modal').scrollTop = 0;
    const stage = $('chatReview').querySelector('.draftStage');
    s.cursor.draft(stage, draft.scenes);
    $('dropDraft').onclick = () => {
      closeDialog();
      finish(s, false);
    };
    $('addDraft').onclick = () => {
      if (!connected(s) || s.pending?.draft !== draft) return;
      try {
        const ids = draft.apply();
        closeDialog();
        if (ids.length > 1 && !narrow()) frameBoards(ids.map((id) => boardMap.get(id)));
        toast(count + ' ' + noun + ' added · Undo available');
        finish(s, true);
      } catch (e) {
        $('draftError').textContent = e.message;
      }
    };
  }
  function menu(message = '') {
    const pending = all().find((g) => !g.authorized);
    const agent = pending?.agent;
    const client = names[agent];
    const title = pending
      ? pending.check
        ? 'Approve this chat?'
        : 'Invite ' + client
      : guests.size
        ? 'Canvas chats'
        : 'Invite a chat';
    let body = '';
    if (pending) {
      if (pending.check) {
        const check = pending.check;
        body =
          '<p>Compare this number with the one in your ' +
          client +
          ' chat. Only approve if they match.</p>' +
          '<strong id="guestCheck">' +
          check.slice(0, 3) +
          ' ' +
          check.slice(3) +
          '</strong>' +
          '<p>This chat can suggest new designs for 30 minutes. You decide what to add.</p>' +
          '<label class="guestScope"><input type="checkbox" id="guestRead"><span>Also share the current page<b>' +
          esc(boardTitle(board())) +
          '</b><small>Allow access to visible layers, text and previews.</small></span></label>' +
          '<button id="allowChat" class="primary" ' +
          (pending.allowing ? 'disabled' : '') +
          '>Approve chat</button>';
      } else if (pending.waiting) {
        body =
          '<p class="guestStatus" role="status">' +
          (pending.copied ? 'Prompt copied' : 'Your invitation is ready') +
          '</p>' +
          '<h3>Paste the prompt into a new ' +
          client +
          ' chat.</h3>' +
          '<p>Send it, then come back to match the number. Keep this tab open. The invitation lasts five minutes.</p>' +
          '<textarea aria-label="Invitation prompt" readonly id="chatPrompt" rows="5">' +
          esc(lukisInvitePrompt(agent, pending.id)) +
          '</textarea>' +
          '<button id="copyChat" class="primary">' +
          icon('copy') +
          (pending.copied ? 'Copy again' : 'Copy prompt') +
          '</button>';
      } else body = '<p role="status">Preparing the invitation…</p>';
      body +=
        '<button id="cancelChat" class="border">' +
        (pending.check ? 'Decline' : 'Cancel invitation') +
        '</button>';
    } else {
      if (!guests.size)
        body =
          '<p>Choose a chat with terminal access. Copy the prompt, paste it there and confirm the matching number here.</p>';
      for (const g of all()) {
        const stale = g.cap && !g.cap.isCurrent();
        const status = g.pending
          ? 'Review requested'
          : stale
            ? 'Page access paused'
            : g.cap
              ? 'Sharing one page'
              : 'New designs only';
        const until = new Date(g.expiresAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        body +=
          '<section data-guest="' +
          g.agent +
          '"><div class="guestHead"><b class="guestLabel ' +
          g.agent +
          '">' +
          names[g.agent] +
          '</b><small>Until ' +
          esc(until) +
          '</small></div>' +
          '<p>' +
          status +
          (g.cap && !stale ? ' · ' + esc(g.cap.snapshot.design) : '') +
          '</p>' +
          (g.pending
            ? '<div class="guestRow"><button data-do="review" class="primary" ' +
              (stale && !g.pending.draft ? 'disabled' : '') +
              '>Review ' +
              (g.pending.draft ? 'draft' : 'edit') +
              '</button><button data-do="discard" class="border">Discard</button></div>'
            : '<div class="guestRow"><button data-do="share" class="border">' +
              (g.cap && !stale ? 'Stop sharing page' : 'Share current page') +
              '</button></div>') +
          '<button data-do="end" class="danger">Disconnect ' +
          names[g.agent] +
          '</button></section>';
      }
      if (guests.size < 2)
        body +=
          '<div class="guestRow">' +
          Object.keys(names)
            .filter((k) => !guests.has(k))
            .map(
              (k) =>
                '<button class="border" data-invite="' +
                k +
                '">' +
                icon('plus') +
                'Invite ' +
                names[k] +
                '</button>',
            )
            .join('') +
          '</div>';
    }
    dialog(
      title,
      '<div id="invitePanel">' +
        (message ? '<p class="danger" role="alert">' + esc(message) + '</p>' : '') +
        body +
        '</div>',
    );
    $('modal').scrollTop = 0;
    if (pending) {
      $('cancelChat').onclick = () => end(pending);
      if ($('copyChat'))
        $('copyChat').onclick = async () => {
          const field = $('chatPrompt'),
            btn = $('copyChat');
          try {
            await navigator.clipboard.writeText(field.value);
            btn.textContent = 'Copied';
          } catch {
            field.focus();
            field.select();
            btn.textContent = 'Copy the selected prompt';
          }
        };
      if ($('allowChat'))
        $('allowChat').onclick = () => {
          if (pending.allowing || pending.socket.readyState !== 1) return;
          try {
            if ($('guestRead').checked) share(pending);
            pending.allowing = true;
            $('allowChat').disabled = true;
            pending.socket.send(JSON.stringify({ type: 'allow', check: pending.check }));
          } catch (e) {
            menu(e.message);
          }
        };
    } else {
      for (const el of $('invitePanel').querySelectorAll('[data-invite]'))
        el.onclick = () => start(el.dataset.invite);
      for (const el of $('invitePanel').querySelectorAll('[data-do]')) {
        const g = guests.get(el.closest('section').dataset.guest);
        el.onclick = () => {
          if (el.dataset.do === 'end') return end(g);
          if (el.dataset.do === 'review') return review(g);
          if (el.dataset.do === 'discard') return finish(g, false);
          if (g.cap?.isCurrent()) {
            g.cap = g.preview = null;
            g.cursor.idle();
            return menu();
          }
          dialog(
            'Share with ' + names[g.agent] + '?',
            '<div id="invitePanel"><b>' +
              esc(boardTitle(board())) +
              '</b>' +
              '<p>This chat will receive visible layer details, text and previews of this page. You review any proposed changes.</p>' +
              '<button class="primary" id="shareChatPage">Share this page</button><button id="backToChats" class="border">Back</button></div>',
          );
          $('backToChats').onclick = () => menu();
          $('shareChatPage').onclick = () => {
            if (!connected(g)) return menu('Reconnect this chat first.');
            try {
              share(g);
              menu();
            } catch (e) {
              menu(e.message);
            }
          };
        };
      }
    }
  }
  function launch() {
    if (location.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(location.hostname))
      return connectAI();
    let invite;
    try {
      const storageKey = 'lukis.pendingInvite';
      const raw = sessionStorage.getItem(storageKey);
      sessionStorage.removeItem(storageKey);
      invite = JSON.parse(raw);
    } catch {}
    if (
      invite &&
      Object.hasOwn(names, invite.agent) &&
      typeof invite.id === 'string' &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(invite.id)
    )
      start(invite.agent, invite.id, invite.copied === true);
    else menu();
  }
  addEventListener('pagehide', () => all().forEach((g) => end(g)));
  return { menu, launch, active: () => guests.size > 0 };
})();
