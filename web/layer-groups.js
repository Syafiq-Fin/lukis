// Named folders are local to an artboard. Keep the scene flat so creating or
// removing a group never repaints overlapping layers in a different order.
const collapsedLayerGroups = new Set();
function layerGroupKey(id) {
  return key() + '/' + id;
}
function layerGroupAction(layers = design().layers) {
  const picked = layers.filter((l) => selection.has(l.id));
  const groups = componentGroups(picked, 'layerGroup');
  if (!groups.size) return picked.length > 1 ? 'Group' : '';
  if (groups.size === 1 && picked.every((l) => l.layerGroup)) return 'Ungroup';
  // Only combine whole folders. Drilling into a child must not silently
  // break up the rest of its folder.
  if (layers.some((l) => groups.has(l.layerGroup?.id) && !selection.has(l.id))) return '';
  return groups.size === 1 ? 'Add to group' : 'Merge groups';
}

function groupLayers() {
  const layers = design().layers;
  const action = layerGroupAction(layers);
  if (!action || action === 'Ungroup')
    return toast('Select two or more layers or whole groups to group them.');
  const existing = layers.find((l) => selection.has(l.id) && l.layerGroup)?.layerGroup;
  const names = new Set(layers.map((l) => l.layerGroup?.name));
  let n = 1;
  while (names.has('Group ' + n)) n++;
  const id = existing?.id || uid();
  const name = existing?.name || 'Group ' + n;
  collapsedLayerGroups.delete(layerGroupKey(id));
  changeLayer(
    (_, scene) => {
      for (const l of scene.layers) if (selection.has(l.id)) l.layerGroup = { id, name };
    },
    'all',
    false,
  );
  const header = $('layerStack')?.querySelector('.ly-group[data-group="' + CSS.escape(id) + '"]');
  header?.scrollIntoView({ block: 'nearest' });
  header?.querySelector('.item').focus({ preventScroll: true });
  const message = name + ' · ' + selection.size + ' layers';
  if (header) $('layerPanel').querySelector('.ly-status').textContent = message;
  else if (!$('modal').open) toast(message);
}
function ungroupLayers() {
  const groups = componentGroups(
    design().layers.filter((l) => selection.has(l.id)),
    'layerGroup',
  );
  if (!groups.size) return toast('Select a group to ungroup it.');
  changeLayer(
    (_, scene) => {
      for (const l of scene.layers) if (groups.has(l.layerGroup?.id)) delete l.layerGroup;
    },
    'all',
    false,
  );
  $('layerStack')?.querySelector('.ly-selected .item')?.focus();
  const message = groups.size === 1 ? 'Ungrouped layers' : 'Ungrouped ' + groups.size + ' groups';
  if ($('layerPanel')) $('layerPanel').querySelector('.ly-status').textContent = message;
  else if (!$('modal').open) toast(message);
}

// Duplicated folders move independently of their originals. A single copied
// child is an ordinary layer. Split SVGs keep the original folder.
function syncLayerGroups(before, after) {
  const prior = new Set(before.layers.map((l) => l.id));
  const newLayers = after.layers.filter((l) => !prior.has(l.id));
  const added = after.layers.length === before.layers.length + newLayers.length ? newLayers : [];
  for (const items of componentGroups(added, 'layerGroup').values()) {
    const id = uid();
    for (const l of items) l.layerGroup = { ...l.layerGroup, id };
  }
  for (const items of componentGroups(after.layers, 'layerGroup').values())
    if (items.length < 2) delete items[0].layerGroup;
}

function folderPeers(scene, layer) {
  return scene.layers
    .filter((l) => l.layerGroup?.id === layer.layerGroup.id && !l.locked)
    .map((l) => l.id);
}
