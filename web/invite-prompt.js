// The unique URL can ask to join. It never grants access to the canvas.
function lukisInvitePrompt(agent, id) {
  const name = agent === 'claude' ? 'Claude Code' : 'Codex';
  const url = location.origin + '/api/ai/invite/' + id;
  return (
    'Join my open Lukis canvas as ' +
    name +
    '. Use curl to read the guide at ' +
    url +
    ' and join. Keep the cookie private. Show me the matching number for approval in Lukis, then ask what to create. ' +
    'Send "working" before planning a design or edit, and "idle" if you stop without sending a preview, proposal or draft. Leave drafts for my review.'
  );
}
