// 每个窗口保存最近一次实际布局变化。记录里的标签编号只在本次浏览器会话内有效。
const TabGodUndo = (() => {
  const NO_GROUP = -1;
  const MISSING_SHARED_GROUP = '原共享分组已解散，无法恢复共享关系';
  const { getOrganizeUndoKey, SETTINGS_STORAGE_KEY } = globalThis.TabGodGrouping;

  class LayoutConflict extends Error {}

  async function readLayout(windowId, existingTabs) {
    const [tabs, nativeGroups] = await Promise.all([
      existingTabs ?? chrome.tabs.query({ windowId }),
      chrome.tabGroups.query({ windowId })
    ]);
    const ordered = [...tabs].sort((a, b) => a.index - b.index);
    const used = new Set(ordered.map((tab) => tab.groupId));
    const groups = {};
    for (const group of nativeGroups) {
      if (used.has(group.id)) {
        groups[group.id] = {
          title: group.title || '', color: group.color, collapsed: group.collapsed, shared: Boolean(group.shared)
        };
      }
    }
    if (ordered.some((tab) => tab.groupId >= 0 && !groups[tab.groupId])) {
      throw new Error('窗口分组正在变化，请重试');
    }
    return {
      tabs: ordered.map(({ id, groupId, pinned }) => ({ id, groupId, pinned })),
      groups,
      activeId: ordered.find((tab) => tab.active)?.id
    };
  }

  function sameTab(a, b) {
    return a.id === b.id && a.pinned === b.pinned && a.groupId === b.groupId;
  }

  function sameGroup(a, b) {
    return b && a.title === b.title && a.color === b.color && a.collapsed === b.collapsed && a.shared === b.shared;
  }

  function sameLayout(a, b) {
    return a.tabs.length === b.tabs.length && a.tabs.every((tab, i) => sameTab(tab, b.tabs[i]))
      && Object.entries(a.groups).every(([id, group]) => sameGroup(group, b.groups[id]));
  }

  function layoutData({ tabs, groups }) {
    return { tabs, groups };
  }

  async function record(windowId, tabs, operation, fromThreshold = false) {
    const before = await readLayout(windowId, tabs);
    const changedTabs = new Set();
    const changedGroups = new Set();
    const noteWrite = (ids, groupId) => {
      for (const id of ids) {
        changedTabs.add(id);
      }
      if (groupId !== undefined) {
        changedGroups.add(groupId);
      }
    };
    let result;
    try {
      result = await operation(noteWrite);
    } finally {
      // 部分失败也可能已经改动了浏览器。用实际结果生成撤回记录，空操作保留上一条。
      if (changedTabs.size || changedGroups.size) {
        const key = getOrganizeUndoKey(windowId);
        try {
          const after = await readLayout(windowId);
          if (!sameLayout(before, after)) {
            checkUnrelatedChanges(before, after, changedTabs, changedGroups);
            const entry = { id: crypto.randomUUID(), before: layoutData(before), after: layoutData(after), fromThreshold };
            await chrome.storage.session.set({ [key]: entry });
          }
        } catch (error) {
          await chrome.storage.session.remove(key);
          if (result) {
            result.undoWarning = `本次整理无法撤回：${error.message}`;
          }
        }
      }
    }
    return result;
  }

  function makeTarget({ before, after }, current) {
    const originalIds = new Set(before.tabs.map((tab) => tab.id));
    const present = new Set(current.tabs.map((tab) => tab.id));
    const expected = after.tabs.filter((tab) => originalIds.has(tab.id) && present.has(tab.id));
    const survivors = new Set(expected.map((tab) => tab.id));
    const live = current.tabs.filter((tab) => survivors.has(tab.id));
    for (const [i, tab] of live.entries()) {
      if (tab.id !== expected[i].id) {
        throw new LayoutConflict('原标签的顺序已手动调整');
      }
      if (tab.pinned !== expected[i].pinned || tab.groupId !== expected[i].groupId) {
        throw new LayoutConflict(`原窗口第 ${current.tabs.indexOf(tab) + 1} 个标签的固定状态或分组已改变`);
      }
    }

    // 新页占住现在的位置。只把仍在原窗口的旧页按整理前的顺序填回其余位置。
    const previous = before.tabs.filter((tab) => survivors.has(tab.id));
    const originalGroups = new Set(previous.map((tab) => tab.groupId));
    const involvedGroups = new Set([...originalGroups, ...expected.map((tab) => tab.groupId)]);
    for (const id of involvedGroups) {
      const group = current.groups[id];
      const saved = after.groups[id];
      if (group && saved && (group.title !== saved.title || group.color !== saved.color || group.shared !== saved.shared)) {
        throw new LayoutConflict(`分组「${group.title || '未命名'}」已被修改`);
      }
    }
    let index = 0;
    const tabs = current.tabs.map((tab) => {
      if (!survivors.has(tab.id)) {
        return { ...tab };
      }
      const original = previous[index];
      index += 1;
      return { ...original };
    });
    const groups = {};
    let lastGroup = NO_GROUP;
    for (const tab of tabs) {
      const id = tab.groupId;
      if (id >= 0 && id !== lastGroup) {
        const meta = originalGroups.has(id) ? before.groups[id] : current.groups[id];
        if (groups[id]) {
          throw new LayoutConflict(`新页的位置会拆开「${meta.title || '未命名分组'}」`);
        }
        if (meta.shared && !current.groups[id]) {
          throw new LayoutConflict(MISSING_SHARED_GROUP);
        }
        groups[id] = { ...meta };
        const liveGroup = current.groups[id];
        if (liveGroup && after.groups[id] && liveGroup.collapsed !== after.groups[id].collapsed) {
          groups[id].collapsed = liveGroup.collapsed;
        }
      }
      if (id >= 0 && tab.id === current.activeId) {
        groups[id].collapsed = false;
      }
      lastGroup = id;
    }
    return { tabs, groups };
  }

  function remaining(target, current) {
    const tabs = target.tabs.filter((tab, i) => !current.tabs[i] || !sameTab(tab, current.tabs[i])).length;
    const groups = Object.entries(target.groups).filter(([id, group]) => !sameGroup(group, current.groups[id])).length;
    return { tabs, groups };
  }

  // 单次 Chrome 操作可能连带调整组内位置，但没有参与这一步的页面之间应保持原顺序和归属。
  function checkUnrelatedChanges(previous, next, affected, metadataGroups) {
    const previousById = new Map(previous.tabs.map((tab) => [tab.id, tab]));
    const nextIds = new Set(next.tabs.map((tab) => tab.id));
    const untouched = previous.tabs.filter((tab) => nextIds.has(tab.id) && !affected.has(tab.id));
    const still = next.tabs.filter((tab) => previousById.has(tab.id) && !affected.has(tab.id));
    if (untouched.some((tab, i) => !sameTab(tab, still[i]))) {
      throw new LayoutConflict('操作期间其他标签被移动或重新分组');
    }
    if (next.tabs.some((tab) => previousById.has(tab.id) && previousById.get(tab.id).pinned !== tab.pinned)) {
      throw new LayoutConflict('操作期间标签的固定状态被修改');
    }
    for (const [id, group] of Object.entries(previous.groups)) {
      const live = next.groups[id];
      if (live && !metadataGroups.has(Number(id)) && (group.title !== live.title || group.color !== live.color || group.shared !== live.shared)) {
        throw new LayoutConflict('操作期间其他分组被修改');
      }
    }
    return next.tabs.length !== previous.tabs.length || next.tabs.some((tab) => !previousById.has(tab.id));
  }

  function progressText(target, current) {
    const pending = remaining(target, current);
    return `已就位 ${target.tabs.length - pending.tabs} 个标签、${Object.keys(target.groups).length - pending.groups} 个分组，待恢复 ${pending.tabs} 个标签、${pending.groups} 个分组`;
  }

  async function restore(windowId, recordId) {
    const key = getOrganizeUndoKey(windowId);
    const entry = (await chrome.storage.session.get(key))[key];
    if (!entry || entry.id !== recordId) {
      throw new Error('撤回记录已更新，请查看当前窗口的最新记录');
    }
    let current = await readLayout(windowId);
    let target;
    let wrote = false;
    let verifyWrite;
    const change = async (ids, perform, metadataGroup) => {
      const previous = current;
      verifyWrite = async () => {
        current = await readLayout(windowId);
        verifyWrite = null;
        if (checkUnrelatedChanges(previous, current, new Set(ids), new Set([metadataGroup]))) {
          throw new Error('撤回期间窗口标签数量或成员发生变化');
        }
      };
      try {
        await perform();
        wrote = true;
      } finally {
        await verifyWrite();
      }
    };
    try {
      target = makeTarget(entry, current);
      // 先补齐原组，避免先解散一个仍可复用的原生组。重建的组用 Chrome 返回的新编号继续核对。
      for (const originalId of Object.keys(target.groups).map(Number)) {
        const members = target.tabs.filter((tab) => tab.groupId === originalId);
        const memberIds = new Set(members.map((tab) => tab.id));
        const missing = current.tabs.filter((tab) => memberIds.has(tab.id) && tab.groupId !== originalId).map((tab) => tab.id);
        if (!missing.length) {
          continue;
        }
        if (current.groups[originalId]) {
          await change(missing, () => chrome.tabs.group({ groupId: originalId, tabIds: missing }));
        } else {
          if (target.groups[originalId].shared) {
            throw new LayoutConflict(MISSING_SHARED_GROUP);
          }
          await change(missing, async () => {
            const id = await chrome.tabs.group({ createProperties: { windowId }, tabIds: missing });
            for (const tab of members) {
              tab.groupId = id;
            }
            target.groups[id] = target.groups[originalId];
            delete target.groups[originalId];
          });
        }
      }
      const loose = new Set(target.tabs.filter((tab) => tab.groupId === NO_GROUP).map((tab) => tab.id));
      const grouped = current.tabs.filter((tab) => tab.groupId >= 0 && loose.has(tab.id)).map((tab) => tab.id);
      if (grouped.length) {
        await change(grouped, () => chrome.tabs.ungroup(grouped));
      }

      // 组是连续的整块。先把整组移到原位置，再排组内标签，可保留组身份和组间的散页。
      for (let start = 0; start < target.tabs.length;) {
        const first = target.tabs[start];
        let end = start + 1;
        if (first.groupId >= 0) {
          while (end < target.tabs.length && target.tabs[end].groupId === first.groupId) {
            end += 1;
          }
          if (current.tabs[start].groupId !== first.groupId) {
            const ids = target.tabs.slice(start, end).map((tab) => tab.id);
            await change(ids, () => chrome.tabGroups.move(first.groupId, { index: start }));
          }
        }
        for (let index = start; index < end; index += 1) {
          const id = target.tabs[index].id;
          if (current.tabs[index].id !== id) {
            await change([id], () => chrome.tabs.move(id, { index }));
          }
        }
        start = end;
      }
      for (const [keyId, meta] of Object.entries(target.groups)) {
        const id = Number(keyId);
        if (current.tabs.some((tab) => tab.id === current.activeId && tab.groupId === id)) {
          meta.collapsed = false;
        }
        if (!sameGroup(meta, current.groups[id])) {
          const { title, color, collapsed } = meta;
          await change([], () => chrome.tabGroups.update(id, { title, color, collapsed }), id);
        }
      }
      if (!sameLayout(target, current)) {
        throw new Error('Chrome 尚未完成全部位置或分组调整');
      }
    } catch (failure) {
      let error = failure;
      if (verifyWrite) {
        // Chrome 可能已经完成写入，而标签和分组的并行读取恰好跨过一次变化。
        // 登记重试位置前重新核实这一步，避免把写入前的布局当作已确认的结果。
        try {
          await verifyWrite();
        } catch (verificationError) {
          error = verificationError;
        }
      }
      if (error instanceof LayoutConflict) {
        await chrome.storage.session.remove(key);
        const progress = wrote ? `${progressText(target, current)}。` : '';
        throw new Error(`${progress}${error.message}，已停止撤回`);
      }
      if (!target) {
        throw error;
      }
      await chrome.storage.session.set({ [key]: { ...entry, before: target, after: layoutData(current) } });
      if (verifyWrite) {
        return { partial: true, message: `暂时无法核对撤回进度：${error.message}。可重试。` };
      }
      return {
        partial: true,
        message: `${progressText(target, current)}。${error.message}，可重试。`
      };
    }
    await chrome.storage.session.remove(key);
    let message = '已恢复整理前的标签顺序和分组';
    if (entry.fromThreshold) {
      const stored = await chrome.storage.local.get([SETTINGS_STORAGE_KEY]);
      const settings = globalThis.TabGodGrouping.normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
      message = `标签布局已恢复，分组阈值仍为 ${settings.minTabsPerGroup}`;
    }
    return { partial: false, message };
  }

  return { record, restore };
})();
