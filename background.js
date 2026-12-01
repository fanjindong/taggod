if (typeof importScripts === 'function') {
  // 后台和弹窗必须加载同一份分组规则实现，避免两个入口再次产生语义分叉。
  importScripts('grouping.js');
  importScripts('organize-undo.js');
}

const {
  CUSTOM_GROUP_KEY_PREFIX,
  GROUP_SELECTION_REQUIRED,
  ORGANIZE_TABS_ACTION,
  UNDO_ORGANIZE_ACTION,
  RECENTLY_CLOSED_RESULT_TYPE,
  MAX_GROUP_RULE_CONDITION_COUNT,
  findCustomGroupsByTitle,
  buildGroupRuleIdentity,
  buildResolvedGroupTitleMapFromGroupInfos,
  countConditionTreeConditions,
  getDomainKey,
  getHostnameKey,
  getResolvedGroupInfoFromNormalizedSettings,
  getTabUrl,
  normalizeGroupRule,
  normalizeConditionTree,
  normalizeSettings
} = globalThis.TabGodGrouping;

const STORAGE_KEYS = {
  settings: globalThis.TabGodGrouping.SETTINGS_STORAGE_KEY
};

const GROUP_COLORS = ['blue', 'green', 'yellow', 'red', 'purple', 'cyan', 'orange', 'pink', 'grey'];

// Chrome 限制最近关闭会话查询最多 25 条，请求更大数值会直接抛错。
const RECENTLY_CLOSED_SESSION_LIMIT = 25;
// 会话里的关闭窗口可能包含多个标签，拆分后的搜索结果仍要限量，避免弹窗输入时处理过多数据。
const RECENTLY_CLOSED_SEARCH_LIMIT = 100;
// 快捷键反馈只短暂占用扩展徽标，避免长期遮挡用户对扩展状态的判断。
const COMMAND_BADGE_CLEAR_DELAY_MS = 3000;
const COMMAND_BADGE_SUCCESS_COLOR = '#15803d';
const COMMAND_BADGE_ERROR_COLOR = '#b91c1c';

let commandBadgeClearTimer = null;
let settingsWriteQueue = Promise.resolve();
const windowGroupingTasks = new Map();

chrome.windows.onRemoved.addListener((windowId) =>
  runWindowGrouping(windowId, () => chrome.storage.session.remove(globalThis.TabGodGrouping.getOrganizeUndoKey(windowId)))
);

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'gclid'
]);

function normalizeUrlForDuplicate(url) {
  const rawUrl = String(url || '');
  try {
    const parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return rawUrl;
    }

    if (parsedUrl.search) {
      const parts = parsedUrl.search.slice(1).split('&');
      const remaining = parts.filter((part) => {
        // 追踪参数名都是 ASCII。只解码键名里的 ASCII 转义，保留文件名等业务参数的原始字节。
        const name = part.split('=', 1)[0].replace(/%[0-7][0-9a-f]/gi, decodeURIComponent);
        return !TRACKING_QUERY_PARAMS.has(name);
      });
      if (remaining.length !== parts.length) {
        parsedUrl.search = remaining.length ? `?${remaining.join('&')}` : '';
      }
    }
    return parsedUrl.href;
  } catch (error) {
    // 异常网址不能安全规范化，保留原值可以避免把内部页面错误合并。
    return rawUrl;
  }
}

function getGroupColor(index) {
  // Chrome 原生分组颜色数量有限，循环使用可以保证任意数量主域名都有稳定颜色。
  return GROUP_COLORS[index % GROUP_COLORS.length];
}

function shouldCreateNativeGroup(groupInfos, normalizedSettings) {
  // 多条规则可把不同标签归入同一组。只有实际决定过归属的规则，才能按优先顺序覆盖阈值。
  const appliedRuleIds = new Set(groupInfos.map((info) => info.ruleId));
  const override = normalizedSettings.groupRules.find((rule) =>
    rule.minTabsPerGroup !== null && appliedRuleIds.has(rule.id)
  );
  return groupInfos.length >= (override?.minTabsPerGroup ?? normalizedSettings.minTabsPerGroup);
}

function isPriorityGroup(settings, groupKey) {
  return settings.priorityGroups.some((group) => group.groupKey === groupKey);
}

/**
 * 为一次批量整理预先解析全部标签分组，避免排序比较器重复遍历规则。
 * @param {Array<Object>} tabs Chrome 标签页列表。
 * @param {Object} normalizedSettings 已归一化的插件配置。
 * @returns {Map<Object, Object>} 标签对象到最终分组信息的映射。
 */
function buildResolvedGroupInfoMap(tabs, normalizedSettings) {
  const resolvedGroupInfoMap = new Map();

  (Array.isArray(tabs) ? tabs : []).forEach((tab) => {
    resolvedGroupInfoMap.set(tab, getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings));
  });

  return resolvedGroupInfoMap;
}

function getResolvedGroupInfoFromMap(tab, normalizedSettings, resolvedGroupInfoMap) {
  if (resolvedGroupInfoMap && resolvedGroupInfoMap.has(tab)) {
    return resolvedGroupInfoMap.get(tab);
  }

  // 独立调用兼容旧入口；批量整理会始终命中预计算映射。
  return getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings);
}

function buildPriorityGroupOrderMapFromNormalizedSettings(normalizedSettings) {
  const orderMap = new Map();

  normalizedSettings.priorityGroups.forEach((group, index) => {
    // 使用归一化后的连续编号，避免历史配置里的空洞影响实际排序。
    orderMap.set(group.groupKey, Number.isInteger(group.sortOrder) ? group.sortOrder : index);
  });

  return orderMap;
}

function buildCurrentGroupOrderMapFromNormalizedSettings(tabs, normalizedSettings, resolvedGroupInfoMap = null) {
  const orderMap = new Map();

  tabs.forEach((tab) => {
    if (tab.pinned) {
      return;
    }

    const groupKey = getResolvedGroupInfoFromMap(tab, normalizedSettings, resolvedGroupInfoMap).groupKey;

    if (!orderMap.has(groupKey)) {
      // 当前从左到右的首次出现顺序代表用户刚刚手动拖好的分组顺序。
      orderMap.set(groupKey, orderMap.size);
    }
  });

  return orderMap;
}

function buildGroupableDomainSetFromNormalizedSettings(tabs, normalizedSettings, resolvedGroupInfoMap = null) {
  const groups = new Map();

  (Array.isArray(tabs) ? tabs : []).forEach((tab) => {
    if (tab.pinned || typeof tab.id !== 'number') {
      return;
    }

    const info = getResolvedGroupInfoFromMap(tab, normalizedSettings, resolvedGroupInfoMap);
    const groupInfos = groups.get(info.groupKey) || [];
    groupInfos.push(info);
    groups.set(info.groupKey, groupInfos);
  });

  return new Set(Array.from(groups)
    .filter(([, infos]) => shouldCreateNativeGroup(infos, normalizedSettings))
    .map(([groupKey]) => groupKey));
}

function buildOrganizedTabsFromNormalizedSettings(tabs, normalizedSettings) {
  const safeTabs = Array.isArray(tabs) ? tabs : [];
  const resolvedGroupInfoMap = buildResolvedGroupInfoMap(safeTabs, normalizedSettings);
  const currentGroupOrderMap = buildCurrentGroupOrderMapFromNormalizedSettings(
    safeTabs,
    normalizedSettings,
    resolvedGroupInfoMap
  );
  const priorityGroupOrderMap = buildPriorityGroupOrderMapFromNormalizedSettings(normalizedSettings);
  const groupableDomainSet = buildGroupableDomainSetFromNormalizedSettings(
    safeTabs,
    normalizedSettings,
    resolvedGroupInfoMap
  );
  const hostnameMap = new Map();
  const getCachedHostname = (tab) => {
    if (!hostnameMap.has(tab)) {
      hostnameMap.set(tab, getHostnameKey(tab.url || ''));
    }

    return hostnameMap.get(tab);
  };

  return [...safeTabs].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }

    const leftGroupInfo = resolvedGroupInfoMap.get(left);
    const rightGroupInfo = resolvedGroupInfoMap.get(right);
    const leftDomain = leftGroupInfo.groupKey;
    const rightDomain = rightGroupInfo.groupKey;
    const leftIsGroupable = groupableDomainSet.has(leftDomain);
    const rightIsGroupable = groupableDomainSet.has(rightDomain);

    if (leftIsGroupable !== rightIsGroupable) {
      // 只有达到阈值的主域名才会形成 Chrome 原生分组，必须整体排在零散单标签前面。
      return leftIsGroupable ? -1 : 1;
    }

    const leftIsPriority = leftIsGroupable && priorityGroupOrderMap.has(leftDomain);
    const rightIsPriority = rightIsGroupable && priorityGroupOrderMap.has(rightDomain);

    if (leftIsPriority !== rightIsPriority) {
      return leftIsPriority ? -1 : 1;
    }

    if (leftIsPriority && rightIsPriority) {
      const leftPriorityRank = priorityGroupOrderMap.get(leftDomain) ?? Number.POSITIVE_INFINITY;
      const rightPriorityRank = priorityGroupOrderMap.get(rightDomain) ?? Number.POSITIVE_INFINITY;

      if (leftPriorityRank !== rightPriorityRank) {
        // 高级管理里保存的顺序应覆盖当前标签栏顺序，否则上移下移不会影响下一次整理结果。
        return leftPriorityRank - rightPriorityRank;
      }
    }

    const leftCurrentRank = currentGroupOrderMap.get(leftDomain) ?? Number.POSITIVE_INFINITY;
    const rightCurrentRank = currentGroupOrderMap.get(rightDomain) ?? Number.POSITIVE_INFINITY;

    if (leftCurrentRank !== rightCurrentRank) {
      // 当前分组顺序来自最终分组键，避免命中规则与未命中规则的同键标签被其他分组插开。
      return leftCurrentRank - rightCurrentRank;
    }

    const domainCompare = leftDomain.localeCompare(rightDomain, 'zh-CN');

    if (domainCompare !== 0) {
      return domainCompare;
    }

    const leftHostname = getCachedHostname(left);
    const rightHostname = getCachedHostname(right);
    const hostnameCompare = leftHostname.localeCompare(rightHostname, 'zh-CN');

    return hostnameCompare === 0 ? left.index - right.index : hostnameCompare;
  });
}

async function queryCurrentWindowTabs() {
  return chrome.tabs.query({ currentWindow: true });
}

async function queryWindowTabs(windowId, groupId) {
  if (!Number.isInteger(windowId)) {
    throw new Error('目标窗口无效');
  }

  return chrome.tabs.query(groupId === undefined ? { windowId } : { windowId, groupId });
}

function queryTargetWindowTabs(windowId) {
  return Number.isInteger(windowId) ? queryWindowTabs(windowId) : queryCurrentWindowTabs();
}

function getWindowIdFromTabs(tabs) {
  const safeTabs = Array.isArray(tabs) ? tabs : [];
  const activeTab = safeTabs.find((tab) => tab && tab.active && Number.isInteger(tab.windowId));
  const fallbackTab = safeTabs.find((tab) => tab && Number.isInteger(tab.windowId));

  return activeTab ? activeTab.windowId : fallbackTab ? fallbackTab.windowId : null;
}

function getClosedTabEntry(session, windowTabIndex) {
  const fromWindow = Number.isInteger(windowTabIndex);
  const tab = fromWindow ? session.window?.tabs?.[windowTabIndex] : session.tab;
  if (!tab) {
    return null;
  }
  // 窗口内的结果使用窗口会话编号恢复，位置区分同一窗口里网址也相同的标签。
  const windowSessionId = fromWindow ? session.window.sessionId : '';
  const sessionId = String(windowSessionId || tab.sessionId || session.sessionId || '').trim();
  if (!sessionId) {
    return null;
  }
  return {
    tab, sessionId, windowTabIndex,
    id: fromWindow ? `closed-window-${sessionId}-${windowTabIndex}` : `closed-tab-${sessionId}`,
    closedAt: (Number(session.lastModified) || 0) * 1000,
    windowTabCount: fromWindow ? session.window.tabs.length : 0
  };
}

function buildRecentlyClosedTabSnapshotsFromNormalizedSettings(recentlyClosedSessions, normalizedSettings, selectedResult) {
  const sessions = Array.isArray(recentlyClosedSessions) ? recentlyClosedSessions : [];
  const entries = [];
  for (const session of sessions) {
    if (entries.length >= RECENTLY_CLOSED_SEARCH_LIMIT) {
      break;
    }
    const windowTabs = Array.isArray(session.window?.tabs) ? session.window.tabs : [];
    const count = session.tab ? 1 : windowTabs.length;
    for (let i = 0; i < count && entries.length < RECENTLY_CLOSED_SEARCH_LIMIT; i += 1) {
      const entry = getClosedTabEntry(session, session.tab ? undefined : i);
      if (entry) {
        entries.push(entry);
      }
    }
  }

  if (entries.length === RECENTLY_CLOSED_SEARCH_LIMIT && selectedResult
    && !entries.some((entry) => entry.id === selectedResult.id)) {
    // 刚关闭的大窗口可能占满缓存，只按原会话位置查找选中的页面，不必展开所有窗口。
    for (const session of sessions) {
      const entry = getClosedTabEntry(session, selectedResult.windowTabIndex);
      if (entry && entry.id === selectedResult.id) {
        entries[entries.length - 1] = entry;
        break;
      }
    }
  }

  const infos = entries.map((entry) => getResolvedGroupInfoFromNormalizedSettings(entry.tab, normalizedSettings));
  const titles = buildResolvedGroupTitleMapFromGroupInfos(infos, normalizedSettings);
  return entries.map((entry, index) => {
    const info = infos[index];
    return {
      resultType: RECENTLY_CLOSED_RESULT_TYPE,
      id: entry.id,
      sessionId: entry.sessionId,
      windowTabIndex: entry.windowTabIndex,
      title: entry.tab.title || '未命名标签',
      url: entry.tab.url || '',
      groupKey: info.groupKey,
      groupTitle: titles.get(info.groupKey) || info.title || info.groupKey,
      closedAt: entry.closedAt,
      isCurrentWindow: false,
      windowLabel: entry.windowTabCount ? `最近关闭窗口（${entry.windowTabCount} 个标签）` : '最近关闭标签',
      restoreScope: entry.windowTabCount ? 'window' : 'tab',
      index
    };
  });
}

function chooseDuplicateKeepTab(tabs) {
  const sortedTabs = [...tabs].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }

    if (left.active !== right.active) {
      return left.active ? -1 : 1;
    }

    if (left.audible !== right.audible) {
      return left.audible ? -1 : 1;
    }

    return left.index - right.index;
  });

  return sortedTabs[0];
}

function isBulkCloseProtectedTab(tab) {
  return Boolean(
    tab
    && (tab.pinned || tab.active || tab.audible || tab.pendingUrl)
  );
}

function buildDuplicateGroups(tabs, scannedKeepers) {
  const normalizedUrlMap = new Map();

  tabs.forEach((tab) => {
    if (!tab.url || typeof tab.id !== 'number') {
      return;
    }

    const normalizedUrl = normalizeUrlForDuplicate(tab.url);
    const normalizedTabs = normalizedUrlMap.get(normalizedUrl) || [];
    normalizedTabs.push(tab);
    normalizedUrlMap.set(normalizedUrl, normalizedTabs);
  });

  const duplicateGroups = [];

  normalizedUrlMap.forEach((groupTabs, normalizedUrl) => {
    if (groupTabs.length <= 1) {
      return;
    }

    const originalUrlSet = new Set(groupTabs.map((tab) => tab.url || ''));
    const reason = originalUrlSet.size === 1 ? '完整网址重复' : '忽略追踪参数后重复';
    const scannedId = scannedKeepers?.get(normalizedUrl);
    // 新扫描只选网址稳定的保留页。旧确认消息没有保留页编号，仍按原顺序选择并复核。
    const keeperCandidates = scannedKeepers ? groupTabs : groupTabs.filter((tab) => !tab.pendingUrl);
    const keepTab = Number.isInteger(scannedId)
      ? groupTabs.find((tab) => tab.id === scannedId)
      : chooseDuplicateKeepTab(keeperCandidates);
    if (!keepTab || keepTab.pendingUrl) {
      return;
    }
    const closeTabs = groupTabs
      .filter((tab) => tab.id !== keepTab.id && !isBulkCloseProtectedTab(tab))
      .sort((left, right) => left.index - right.index);

    if (closeTabs.length === 0) {
      return;
    }

    duplicateGroups.push({
      duplicateKey: normalizedUrl,
      reason,
      title: keepTab.title || '未命名标签',
      groupKey: getDomainKey(keepTab.url || ''),
      keepTabId: keepTab.id,
      keepTitle: keepTab.title || '未命名标签',
      keepUrl: keepTab.url || '',
      closeTabIds: closeTabs.map((tab) => tab.id),
      closeCount: closeTabs.length,
      tabCount: groupTabs.length
    });
  });

  return duplicateGroups;
}

async function getDuplicateOverview(windowId) {
  // 顶部重复提示会直接引导用户点“智能去重”，必须和去重扫描保持当前窗口口径。
  const tabs = await queryTargetWindowTabs(windowId);
  const duplicateCount = buildDuplicateGroups(tabs).reduce((total, group) => {
    return total + group.closeCount;
  }, 0);

  return {
    duplicateCount
  };
}

async function getRecentlyClosedState(selectedResult) {
  const [recentlyClosedSessions, stored] = await Promise.all([
    chrome.sessions.getRecentlyClosed({ maxResults: RECENTLY_CLOSED_SESSION_LIMIT }),
    chrome.storage.local.get([STORAGE_KEYS.settings])
  ]);
  const settings = normalizeSettings(stored[STORAGE_KEYS.settings]);

  return {
    recentlyClosedTabs: buildRecentlyClosedTabSnapshotsFromNormalizedSettings(
      recentlyClosedSessions,
      settings,
      selectedResult
    )
  };
}

async function getManagementState(windowId) {
  const [tabs, stored] = await Promise.all([
    queryTargetWindowTabs(windowId),
    chrome.storage.local.get([STORAGE_KEYS.settings])
  ]);
  const settings = normalizeSettings(stored[STORAGE_KEYS.settings]);

  return {
    groups: buildGroupSummariesFromNormalizedSettings(tabs, settings),
    settings
  };
}

function findStationaryTabIds(sortedTabs) {
  // 在目标顺序中保留原位置递增的最长子序列，这些标签可以靠其他标签的移动自然就位。
  const tails = [];
  const previousIds = new Map();
  for (const tab of sortedTabs) {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (tails[mid].index < tab.index) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    previousIds.set(tab.id, tails[low - 1]?.id);
    tails[low] = tab;
  }

  const stationaryIds = new Set();
  for (let id = tails.at(-1)?.id; id !== undefined; id = previousIds.get(id)) {
    stationaryIds.add(id);
  }
  return stationaryIds;
}

function runWindowGrouping(windowId, operation) {
  const previous = windowGroupingTasks.get(windowId) || Promise.resolve();
  const task = previous.then(operation, operation);
  windowGroupingTasks.set(windowId, task);
  return task.finally(() => {
    if (windowGroupingTasks.get(windowId) === task) {
      windowGroupingTasks.delete(windowId);
    }
  });
}

async function organizeTabs(targetWindowId) {
  const windowId = Number.isInteger(targetWindowId) ? targetWindowId : (await chrome.windows.getCurrent()).id;
  return runWindowGrouping(windowId, () => organizeWindowTabs(windowId));
}

async function getPreviousTabIndex(placedIds, windowId) {
  const previousId = placedIds.at(-1);
  if (previousId === undefined) {
    return -1;
  }
  const previous = await chrome.tabs.get(previousId).catch(() => null);
  if (previous?.windowId === windowId) {
    return previous.index;
  }
  // 前一页可能被关闭或拖走，从原窗口中找到仍在场的最近一页。
  const tabs = await queryWindowTabs(windowId);
  const positions = new Map(tabs.map((tab) => [tab.id, tab.index]));
  while (placedIds.length && !positions.has(placedIds.at(-1))) {
    placedIds.pop();
  }
  return positions.get(placedIds.at(-1)) ?? -1;
}

async function organizeWindowTabs(windowId) {
  const [tabs, stored] = await Promise.all([
    queryWindowTabs(windowId), chrome.storage.local.get([STORAGE_KEYS.settings])
  ]);
  const settings = normalizeSettings(stored[STORAGE_KEYS.settings]);
  return TabGodUndo.record(windowId, tabs, (noteWrite) => applyWindowOrganization(windowId, tabs, settings, noteWrite));
}

async function applyWindowOrganization(windowId, tabs, settings, noteWrite) {
  const result = { movedCount: 0, unchangedCount: 0, failedMoveCount: 0 };

  if (tabs.length === 0) {
    return Object.assign(result, { groupCount: 0, updatedGroupCount: 0, ungroupedTabCount: 0, failedGroupCount: 0 });
  }

  const sortedTabs = buildOrganizedTabsFromNormalizedSettings(tabs, settings);
  const stationaryIds = findStationaryTabIds(sortedTabs);
  const placedIds = [];

  for (const tab of sortedTabs) {
    if (stationaryIds.has(tab.id)) {
      placedIds.push(tab.id);
      continue;
    }

    try {
      const previousIndex = await getPreviousTabIndex(placedIds, windowId);
      const live = await chrome.tabs.get(tab.id);
      if (live.windowId !== windowId) {
        result.failedMoveCount += 1;
        continue;
      }
      const index = live.index < previousIndex ? previousIndex : previousIndex + 1;
      if (live.index !== index) {
        const movedTab = await chrome.tabs.move(tab.id, { index });
        noteWrite([tab.id]);
        if (movedTab.index !== index || movedTab.windowId !== windowId) {
          throw new Error('标签未移动到目标位置');
        }
        result.movedCount += 1;
      }
      placedIds.push(tab.id);
    } catch (error) {
      result.failedMoveCount += 1;
      // 计划中的移动失败后，后面的标签须按实时位置判断是否仍需移动。
      stationaryIds.clear();
    }
  }

  result.unchangedCount = tabs.length - result.movedCount - result.failedMoveCount;
  const currentTabs = result.movedCount > 0 || result.failedMoveCount > 0
    ? await queryWindowTabs(windowId)
    : tabs;
  const reconcileResult = await reconcileWindowGroupsFromTabs(currentTabs, settings, noteWrite);

  return Object.assign(result, {
    groupCount: reconcileResult.groupedCount,
    updatedGroupCount: reconcileResult.updatedGroupCount,
    ungroupedTabCount: reconcileResult.ungroupedTabCount,
    failedGroupCount: reconcileResult.failedGroupCount
  });
}

async function readCurrentGroupMembers(plannedTabs, groupKey, normalizedSettings) {
  const { windowId, groupId } = plannedTabs[0];
  const plannedIds = new Set(plannedTabs.map((tab) => tab.id));
  const inOneNativeGroup = groupId >= 0 && plannedTabs.every((tab) => tab.groupId === groupId);
  let currentTabs = await queryWindowTabs(windowId, inOneNativeGroup ? groupId : undefined);
  if (inOneNativeGroup) {
    const currentIds = new Set(currentTabs.map((tab) => tab.id));
    if (plannedTabs.some((tab) => !currentIds.has(tab.id))) {
      // 退出原生组的标签可能仍在本窗口，也可能已被拖走。只有前者能参与本次调整。
      currentTabs = await queryWindowTabs(windowId);
    }
  }

  const members = new Map();
  for (const tab of currentTabs) {
    if (!tab.pinned && plannedIds.has(tab.id)) {
      const info = getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings);
      if (info.groupKey === groupKey) {
        members.set(tab, info);
      }
    }
  }
  const tabs = Array.from(members.keys());
  const groupedTabs = tabs.filter((tab) => tab.groupId >= 0);
  const existingId = groupedTabs[0]?.groupId;
  const canReuse = existingId !== undefined && groupedTabs.every((tab) => tab.groupId === existingId)
    && currentTabs.every((tab) => tab.groupId !== existingId || members.has(tab));
  return { tabs, infos: Array.from(members.values()), groupedTabs, reusableGroupId: canReuse ? existingId : undefined };
}

async function reconcileWindowGroupsFromTabs(tabs, normalizedSettings, noteWrite) {
  const groups = new Map();

  tabs.forEach((tab) => {
    if (tab.pinned || typeof tab.id !== 'number') {
      return;
    }

    const groupInfo = getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings);
    const groupKey = groupInfo.groupKey;
    const group = groups.get(groupKey) || { tabs: [], infos: [] };
    group.tabs.push(tab);
    group.infos.push(groupInfo);
    groups.set(groupKey, group);
  });

  let groupIndex = 0;
  let createdGroupCount = 0;
  let ungroupedTabCount = 0;
  const updatedGroupIds = new Set();
  let failedGroupCount = 0;
  const titleMap = buildResolvedGroupTitleMapFromGroupInfos(
    Array.from(groups.values()).flatMap((group) => group.infos), normalizedSettings
  );

  for (const [groupKey, plan] of groups) {
    if (!plan.tabs.some((tab) => tab.groupId >= 0) && !shouldCreateNativeGroup(plan.infos, normalizedSettings)) {
      continue;
    }

    try {
      const { tabs: groupTabs, infos, groupedTabs, reusableGroupId } = await readCurrentGroupMembers(
        plan.tabs, groupKey, normalizedSettings
      );
      if (!shouldCreateNativeGroup(infos, normalizedSettings)) {
        const groupedIds = groupedTabs.map((tab) => tab.id);
        if (groupedIds.length > 0) {
          await chrome.tabs.ungroup(groupedIds);
          noteWrite?.(groupedIds);
          ungroupedTabCount += groupedIds.length;
        }
        continue;
      }

      const windowId = plan.tabs[0].windowId;
      let groupId = reusableGroupId;
      if (groupId === undefined) {
        const tabIds = groupTabs.map((tab) => tab.id);
        groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
        noteWrite?.(tabIds);
        createdGroupCount += 1;
      } else if (groupedTabs.length < groupTabs.length) {
        // 后台页加入原组时保留折叠状态。若加入的是当前页，Chrome 会展开原组以显示它。
        const tabIds = groupTabs.filter((tab) => tab.groupId !== groupId).map((tab) => tab.id);
        await chrome.tabs.group({ groupId, tabIds });
        noteWrite?.(tabIds);
        updatedGroupIds.add(groupId);
      }

      const desiredGroup = {
        title: titleMap.get(groupKey) || groupKey,
        color: getGroupColor(groupIndex)
      };
      groupIndex += 1;
      const existingGroup = await chrome.tabGroups.get(groupId);
      if (existingGroup.windowId !== windowId) {
        continue;
      }
      if (existingGroup.title !== desiredGroup.title || existingGroup.color !== desiredGroup.color) {
        await chrome.tabGroups.update(groupId, desiredGroup);
        noteWrite?.([], groupId);
        if (reusableGroupId !== undefined) {
          updatedGroupIds.add(groupId);
        }
      }
    } catch (error) {
      failedGroupCount += 1;
    }
  }

  return {
    groupedCount: createdGroupCount,
    ungroupedTabCount,
    updatedGroupCount: updatedGroupIds.size,
    failedGroupCount
  };
}

async function reconcileWindowGroupsFromNormalizedSettings(windowId, normalizedSettings) {
  const tabs = await queryWindowTabs(windowId);
  return TabGodUndo.record(windowId, tabs, (noteWrite) => reconcileWindowGroupsFromTabs(tabs, normalizedSettings, noteWrite), true);
}

function buildGroupSummariesFromNormalizedSettings(tabs, normalizedSettings) {
  const groupMap = new Map();
  const resolvedGroupInfoMap = buildResolvedGroupInfoMap(tabs, normalizedSettings);
  const currentGroupOrderMap = buildCurrentGroupOrderMapFromNormalizedSettings(
    tabs,
    normalizedSettings,
    resolvedGroupInfoMap
  );
  const priorityGroupOrderMap = buildPriorityGroupOrderMapFromNormalizedSettings(normalizedSettings);

  tabs.forEach((tab) => {
    if (tab.pinned || typeof tab.id !== 'number') {
      return;
    }

    const groupInfo = resolvedGroupInfoMap.get(tab);
    const groupKey = groupInfo.groupKey;
    const summary = groupMap.get(groupKey) || {
      groupKey,
      title: groupInfo.title,
      tabCount: 0,
      groupInfos: [],
      starred: isPriorityGroup(normalizedSettings, groupKey),
      currentOrder: currentGroupOrderMap.get(groupKey) ?? Number.POSITIVE_INFINITY
    };

    summary.tabCount += 1;
    summary.groupInfos.push(groupInfo);
    groupMap.set(groupKey, summary);
  });

  const groupSummaries = Array.from(groupMap.values()).filter((summary) => {
    // 优先分组列表只展示真实会创建原生分组的项，避免单标签主域名出现无意义星标入口。
    return shouldCreateNativeGroup(summary.groupInfos, normalizedSettings);
  });
  const titleMap = buildResolvedGroupTitleMapFromGroupInfos(
    groupSummaries.flatMap((summary) => summary.groupInfos),
    normalizedSettings
  );

  return groupSummaries.sort((left, right) => {
    if (left.starred !== right.starred) {
      return left.starred ? -1 : 1;
    }

    if (left.starred && right.starred) {
      const leftPriorityRank = priorityGroupOrderMap.get(left.groupKey) ?? Number.POSITIVE_INFINITY;
      const rightPriorityRank = priorityGroupOrderMap.get(right.groupKey) ?? Number.POSITIVE_INFINITY;

      if (leftPriorityRank !== rightPriorityRank) {
        // 列表顺序必须和整理顺序一致，用户才知道上移下移会产生什么结果。
        return leftPriorityRank - rightPriorityRank;
      }
    }

    if (left.currentOrder !== right.currentOrder) {
      return left.currentOrder - right.currentOrder;
    }

    return left.groupKey.localeCompare(right.groupKey, 'zh-CN');
  }).map((summary) => ({
    groupKey: summary.groupKey,
    title: titleMap.get(summary.groupKey) || summary.title || summary.groupKey,
    tabCount: summary.tabCount,
    starred: summary.starred,
    currentOrder: summary.currentOrder
  }));
}

async function scanDuplicateTabs(targetWindowId = null) {
  const tabs = await queryTargetWindowTabs(targetWindowId);
  const windowId = Number.isInteger(targetWindowId) ? targetWindowId : getWindowIdFromTabs(tabs);

  if (!Number.isInteger(windowId)) {
    throw new Error('无法确定重复标签所在窗口');
  }

  return {
    windowId,
    groups: buildDuplicateGroups(tabs)
  };
}

function normalizeSelectedDuplicateTargets(selectedGroups) {
  const targetMap = new Map();

  (Array.isArray(selectedGroups) ? selectedGroups : []).forEach((group) => {
    const duplicateKey = String(group && group.duplicateKey ? group.duplicateKey : '').trim();

    if (!duplicateKey) {
      return;
    }

    (Array.isArray(group.closeTabIds) ? group.closeTabIds : []).forEach((tabId) => {
      if (Number.isInteger(tabId) && !targetMap.has(tabId)) {
        targetMap.set(tabId, { tabId, duplicateKey, keepTabId: group.keepTabId });
      }
    });
  });

  return Array.from(targetMap.values());
}

async function closeSelectedDuplicateTabs(windowId, selectedGroups) {
  if (!Number.isInteger(windowId)) {
    throw new Error('重复标签所在窗口无效，请重新扫描');
  }

  const targets = normalizeSelectedDuplicateTargets(selectedGroups);

  if (targets.length === 0) {
    return {
      closedCount: 0,
      skippedCount: 0,
      failedCount: 0
    };
  }

  const currentTabs = await queryWindowTabs(windowId);
  const scannedKeepers = new Map(targets.map((target) => [target.duplicateKey, target.keepTabId]));
  const currentGroupMap = new Map(buildDuplicateGroups(currentTabs, scannedKeepers).map((group) => [
    group.duplicateKey,
    group
  ]));
  const candidateGroups = new Map();
  let closedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const target of targets) {
    const currentGroup = currentGroupMap.get(target.duplicateKey);

    if (!currentGroup || !currentGroup.closeTabIds.includes(target.tabId)) {
      skippedCount += 1;
      continue;
    }

    const candidates = candidateGroups.get(target.duplicateKey) || {
      group: currentGroup,
      targets: []
    };
    candidates.targets.push(target);
    candidateGroups.set(target.duplicateKey, candidates);
  }

  for (const { group, targets: groupTargets } of candidateGroups.values()) {
    for (let index = 0; index < groupTargets.length; index += 1) {
      const target = groupTargets[index];
      const [keepResult, targetResult] = await Promise.allSettled([
        chrome.tabs.get(group.keepTabId),
        chrome.tabs.get(target.tabId)
      ]);
      const keepTab = keepResult.status === 'fulfilled' ? keepResult.value : null;
      const currentTab = targetResult.status === 'fulfilled' ? targetResult.value : null;

      if (
        !keepTab
        || keepTab.windowId !== windowId
        || keepTab.pendingUrl
        || normalizeUrlForDuplicate(keepTab.url) !== target.duplicateKey
      ) {
        skippedCount += groupTargets.length - index;
        break;
      }

      if (
        !currentTab
        || currentTab.windowId !== windowId
        || isBulkCloseProtectedTab(currentTab)
        || normalizeUrlForDuplicate(currentTab.url) !== target.duplicateKey
      ) {
        skippedCount += 1;
        continue;
      }

      try {
        await chrome.tabs.remove(currentTab.id);
        closedCount += 1;
      } catch (error) {
        failedCount += 1;
      }
    }
  }

  return {
    closedCount,
    skippedCount,
    failedCount
  };
}

async function activateTabAcrossWindows(tabId) {
  if (!Number.isInteger(tabId)) {
    throw new Error('目标标签无效');
  }

  const tab = await chrome.tabs.get(tabId);

  if (!tab || !Number.isInteger(tab.id)) {
    throw new Error('目标标签可能已关闭');
  }

  if (Number.isInteger(tab.windowId)) {
    // 跨窗口切换必须先聚焦窗口，否则只激活标签会让用户看不到目标页面。
    await chrome.windows.update(tab.windowId, { focused: true });
  }

  await chrome.tabs.update(tab.id, { active: true });

  return {
    activated: true,
    windowId: Number.isInteger(tab.windowId) ? tab.windowId : null
  };
}

async function restoreClosedSession(sessionId) {
  const safeSessionId = String(sessionId || '').trim();

  if (!safeSessionId) {
    throw new Error('历史标签无效');
  }

  try {
    const restoredSession = await chrome.sessions.restore(safeSessionId);

    return {
      restored: true,
      sessionId: safeSessionId,
      tabId: restoredSession && restoredSession.tab && Number.isInteger(restoredSession.tab.id)
        ? restoredSession.tab.id
        : null,
      windowId: restoredSession && restoredSession.window && Number.isInteger(restoredSession.window.id)
        ? restoredSession.window.id
        : null
    };
  } catch (error) {
    // 最近关闭会话可能已经被 Chrome 清理或被新的关闭记录挤出，统一提示能避免暴露浏览器内部错误文案。
    throw new Error('历史标签可能已过期');
  }
}

async function getLastFocusedWindowForCloseGuard() {
  if (!chrome.windows || typeof chrome.windows.getLastFocused !== 'function') {
    return null;
  }

  try {
    return await chrome.windows.getLastFocused();
  } catch (error) {
    // 读取失败时先返回空值，由关闭逻辑统一拒绝，避免无法确认当前活动页时误关用户正在看的标签。
    return null;
  }
}

function isFocusedActiveTab(tab, focusedWindow) {
  return Boolean(
    tab
    && tab.active
    && focusedWindow
    && typeof focusedWindow.id === 'number'
    && tab.windowId === focusedWindow.id
  );
}

async function closeSearchResultTab(tabId, expectedUrl) {
  if (!Number.isInteger(tabId)) {
    throw new Error('目标标签无效');
  }

  if (typeof expectedUrl !== 'string') {
    throw new Error('请刷新搜索结果后再关闭标签');
  }

  const focusedWindow = await getLastFocusedWindowForCloseGuard();
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (error) {
    throw new Error('关闭失败，标签可能已经不存在');
  }

  if (!focusedWindow || typeof focusedWindow.id !== 'number') {
    // 无法确认当前活动页时必须拒绝关闭，因为活动标签可能就是用户正在操作的页面。
    throw new Error('该标签受保护，未关闭');
  }

  if (!expectedUrl || tab.pendingUrl || tab.url !== expectedUrl) {
    // 搜索结果可能还指向上一个页面。把最新状态交回弹窗，等用户核对后再操作。
    return { changedTab: tab };
  }

  if (tab.pinned || tab.audible || isFocusedActiveTab(tab, focusedWindow)) {
    throw new Error('该标签受保护，未关闭');
  }

  try {
    await chrome.tabs.remove(tabId);
  } catch (error) {
    throw new Error('关闭失败，请稍后重试');
  }

  return {
    closedTabId: tabId,
    title: tab.title || '',
    url: getTabUrl(tab)
  };
}

async function togglePriorityGroup(groupKey) {
  let starred = false;
  const settings = await updateStoredSettings((current) => {
    if (typeof groupKey === 'string' && groupKey.startsWith(CUSTOM_GROUP_KEY_PREFIX)
      && !current.groupRules.some((rule) => rule.targetGroupKey === groupKey)) {
      throw new Error('这个自定义分组已不存在');
    }
    const existingIndex = current.priorityGroups.findIndex((group) => group.groupKey === groupKey);
    if (existingIndex >= 0) {
      current.priorityGroups.splice(existingIndex, 1);
    } else {
      current.priorityGroups.push({
        groupKey, title: groupKey, starredAt: Date.now(), sortOrder: current.priorityGroups.length
      });
      starred = true;
    }
    return current;
  });

  return {
    groupKey,
    starred,
    priorityCount: settings.priorityGroups.length
  };
}

async function movePriorityGroup(groupKey, direction, adjacentGroupKey) {
  let moved = false;
  let movedGroup = null;
  const settings = await updateStoredSettings((settings) => {
    const groupIndex = settings.priorityGroups.findIndex((group) => group.groupKey === groupKey);

    if (groupIndex < 0) {
      throw new Error('没有找到要移动的优先分组');
    }

    movedGroup = settings.priorityGroups[groupIndex];
    const step = direction === 'down' ? 1 : -1;
    const targetIndex = adjacentGroupKey === undefined
      ? groupIndex + step
      : settings.priorityGroups.findIndex((group) => group.groupKey === adjacentGroupKey);

    if (targetIndex < 0 || targetIndex >= settings.priorityGroups.length || Math.sign(targetIndex - groupIndex) !== step) {
      // 相邻分组可能已被取消星标或移到另一侧，旧按钮不能反向改动新顺序。
      return settings;
    }

    const nextPriorityGroups = settings.priorityGroups.slice();
    nextPriorityGroups[groupIndex] = nextPriorityGroups[targetIndex];
    nextPriorityGroups[targetIndex] = movedGroup;
    moved = true;

    return Object.assign({}, settings, {
      priorityGroups: nextPriorityGroups.map((group, index) => Object.assign({}, group, {
        sortOrder: index
      }))
    });
  });

  return {
    group: movedGroup,
    moved,
    settings
  };
}

function getGroupKeyForNewRule(targetTitle, settings, selectedGroupKey) {
  const matches = findCustomGroupsByTitle(settings.groupRules, targetTitle);
  if (selectedGroupKey && matches.some((rule) => rule.targetGroupKey === selectedGroupKey)) {
    return selectedGroupKey;
  }
  if (selectedGroupKey || matches.length > 1) {
    const message = selectedGroupKey ? '目标分组已变化，请核对后再保存' : '有多个同名分组，请选择要归入的分组';
    throw Object.assign(new Error(message), { code: GROUP_SELECTION_REQUIRED });
  }
  if (matches.length === 1) {
    return matches[0].targetGroupKey;
  }

  const baseKey = CUSTOM_GROUP_KEY_PREFIX + targetTitle;
  const usedKeys = new Set(settings.groupRules.map((rule) => rule.targetGroupKey));
  let key = baseKey;
  for (let suffix = 2; usedKeys.has(key); suffix += 1) {
    key = `${baseKey}#${suffix}`;
  }
  return key;
}

function buildRuleForCreate(rule, settings, selectedGroupKey) {
  if (!rule) {
    throw new Error('分组规则不能为空');
  }

  const now = Date.now();
  const targetTitle = String(rule && rule.targetTitle ? rule.targetTitle : '').trim();
  const name = String(rule && rule.name ? rule.name : targetTitle).trim();
  const ruleForCreate = Object.assign({}, rule || {}, {
    id: `rule-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    targetTitle,
    targetGroupKey: getGroupKeyForNewRule(targetTitle, settings, selectedGroupKey)
  });

  assertValidGroupRule(ruleForCreate);

  return normalizeGroupRule(ruleForCreate, ruleForCreate.id);
}

function assertValidGroupRule(rule) {
  if (!rule) {
    throw new Error('分组规则不能为空');
  }

  const identity = buildGroupRuleIdentity(rule);
  const targetTitle = String(rule && rule.targetTitle ? rule.targetTitle : '').trim();
  const conditionTree = normalizeConditionTree(rule && rule.conditionTree);
  const conditionCount = countConditionTreeConditions(conditionTree);

  if (!identity.name) {
    throw new Error('规则名称不能为空');
  }

  if (!targetTitle) {
    throw new Error('目标分组名不能为空');
  }

  if (!conditionTree || conditionCount === 0) {
    throw new Error('至少需要一个匹配条件');
  }

  if (conditionCount > MAX_GROUP_RULE_CONDITION_COUNT) {
    throw new Error(`每条规则最多 ${MAX_GROUP_RULE_CONDITION_COUNT} 个条件`);
  }
}

function updateStoredSettings(updater, afterSave) {
  const write = async () => {
    const stored = await chrome.storage.local.get([STORAGE_KEYS.settings]);
    const settings = normalizeSettings(stored[STORAGE_KEYS.settings]);
    const nextSettings = normalizeSettings(updater(settings));
    await chrome.storage.local.set({ [STORAGE_KEYS.settings]: nextSettings });
    return afterSave ? afterSave(nextSettings) : nextSettings;
  };
  // 各请求只接收自己的写入结果。即使前一个请求失败，下一个也从已落盘的配置开始。
  settingsWriteQueue = settingsWriteQueue.then(write, write);
  return settingsWriteQueue;
}

async function createGroupRule(ruleInput, selectedGroupKey) {
  let createdRule = null;
  const settings = await updateStoredSettings((settings) => {
    createdRule = buildRuleForCreate(ruleInput, settings, selectedGroupKey);

    return Object.assign({}, settings, {
      // 追加到末尾是为了让用户新建规则默认优先级低于现有规则，避免抢占已有匹配。
      groupRules: settings.groupRules.concat(createdRule)
    });
  });

  return {
    rule: createdRule,
    settings
  };
}

async function updateGroupRule(ruleId, partialRule) {
  let updatedRule = null;
  const settings = await updateStoredSettings((settings) => {
    const ruleIndex = settings.groupRules.findIndex((rule) => rule.id === ruleId);

    if (ruleIndex < 0) {
      throw new Error('没有找到要更新的分组规则');
    }

    const currentRule = settings.groupRules[ruleIndex];

    if (
      partialRule
      && Object.prototype.hasOwnProperty.call(partialRule, 'name')
      && !String(partialRule.name || '').trim()
    ) {
      throw new Error('规则名称不能为空');
    }

    const candidateRule = Object.assign({}, currentRule, partialRule || {}, {
      id: currentRule.id,
      // 分组键是规则的稳定身份，禁止通过编辑入口修改，避免已存在分组被悄悄迁移。
      targetGroupKey: currentRule.targetGroupKey
    });

    assertValidGroupRule(candidateRule);
    updatedRule = normalizeGroupRule(candidateRule, currentRule.id);

    const nextRules = settings.groupRules.slice();
    nextRules[ruleIndex] = updatedRule;

    return Object.assign({}, settings, {
      groupRules: nextRules
    });
  });

  return {
    rule: updatedRule,
    settings
  };
}

async function deleteGroupRule(ruleId) {
  let deletedRule = null;
  const settings = await updateStoredSettings((settings) => {
    const ruleIndex = settings.groupRules.findIndex((rule) => rule.id === ruleId);

    if (ruleIndex < 0) {
      throw new Error('没有找到要删除的分组规则');
    }

    deletedRule = settings.groupRules[ruleIndex];

    return Object.assign({}, settings, {
      groupRules: settings.groupRules.filter((rule) => rule.id !== ruleId)
    });
  });

  return {
    rule: deletedRule,
    settings
  };
}

async function moveGroupRule(ruleId, direction) {
  let moved = false;
  let movedRule = null;
  const settings = await updateStoredSettings((settings) => {
    const ruleIndex = settings.groupRules.findIndex((rule) => rule.id === ruleId);

    if (ruleIndex < 0) {
      throw new Error('没有找到要移动的分组规则');
    }

    movedRule = settings.groupRules[ruleIndex];
    const targetIndex = direction === 'down' ? ruleIndex + 1 : ruleIndex - 1;

    if (targetIndex < 0 || targetIndex >= settings.groupRules.length) {
      // 边界移动保持幂等，原因是前端重复点击置顶/置底规则不应产生错误提示。
      return settings;
    }

    const nextRules = settings.groupRules.slice();
    nextRules[ruleIndex] = nextRules[targetIndex];
    nextRules[targetIndex] = movedRule;
    moved = true;

    return Object.assign({}, settings, {
      groupRules: nextRules
    });
  });

  return {
    rule: movedRule,
    moved,
    settings
  };
}

async function updateSettings(partialSettings, windowId) {
  // 旧弹窗没有发送窗口编号，收到消息就开始确定原窗口，配置写入不依赖查询成功。
  const sourceWindow = Promise.allSettled([
    windowId ?? chrome.windows.getCurrent().then((window) => window.id)
  ]);
  const { settings, grouping } = await updateStoredSettings(
    (current) => Object.assign({}, current, partialSettings || {}),
    async (saved) => {
      const [source] = await sourceWindow;
      if (source.status === 'rejected') {
        return { settings: saved, grouping: { groupError: source.reason.message } };
      }
      // 按配置落盘顺序登记窗口操作。其他配置可继续保存，只有同一窗口的分组需要等待。
      const grouping = runWindowGrouping(source.value, () => reconcileWindowGroupsFromNormalizedSettings(source.value, saved))
        .catch((error) => ({ groupError: error.message }));
      return { settings: saved, grouping };
    }
  );
  return { settings, ...await grouping };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message)
    .then((payload) => sendResponse({ ok: true, payload }))
    .catch((error) => {
      sendResponse({
        ok: false,
        code: error?.code,
        error: error && error.message ? error.message : '操作失败'
      });
    });

  return true;
});

async function showCommandBadge(text, color) {
  if (
    !chrome.action
    || typeof chrome.action.setBadgeText !== 'function'
    || typeof chrome.action.setBadgeBackgroundColor !== 'function'
  ) {
    return;
  }

  try {
    if (commandBadgeClearTimer && typeof globalThis.clearTimeout === 'function') {
      globalThis.clearTimeout(commandBadgeClearTimer);
    }

    await Promise.all([
      chrome.action.setBadgeBackgroundColor({ color }),
      chrome.action.setBadgeText({ text })
    ]);

    if (typeof globalThis.setTimeout === 'function') {
      commandBadgeClearTimer = globalThis.setTimeout(() => {
        Promise.resolve(chrome.action.setBadgeText({ text: '' })).catch(() => undefined);
      }, COMMAND_BADGE_CLEAR_DELAY_MS);
    }
  } catch (error) {
    // 徽标只是反馈通道，更新失败不能反过来影响整理结果。
  }
}

async function handleCommand(command, windowId) {
  const operationMap = {
    [ORGANIZE_TABS_ACTION]: organizeTabs
  };
  const operation = operationMap[command];

  if (!operation) {
    return { handled: false, success: false };
  }

  try {
    const result = await operation(windowId);
    if (command === ORGANIZE_TABS_ACTION && (result.failedMoveCount > 0 || result.failedGroupCount > 0 || result.undoWarning)) {
      await showCommandBadge('!', COMMAND_BADGE_ERROR_COLOR);
      return { handled: true, success: false, result };
    }
    await showCommandBadge('✓', COMMAND_BADGE_SUCCESS_COLOR);
    return { handled: true, success: true, result };
  } catch (error) {
    await showCommandBadge('!', COMMAND_BADGE_ERROR_COLOR);
    return {
      handled: true,
      success: false,
      error: error && error.message ? error.message : '操作失败'
    };
  }
}

chrome.commands.onCommand.addListener((command, tab) => {
  // 快捷键没有前台状态区域，统一通过徽标反馈，并在内部消化错误避免未处理拒绝。
  handleCommand(command, tab?.windowId);
});

async function handleMessage(message) {
  const action = message && message.action;

  if (action === 'get-recently-closed-tabs') {
    return getRecentlyClosedState(message.selectedResult);
  }

  if (action === 'get-management-state') {
    return getManagementState(message.windowId);
  }

  if (action === 'get-duplicate-overview') {
    return getDuplicateOverview(message.windowId);
  }

  if (action === ORGANIZE_TABS_ACTION) {
    return organizeTabs(message.windowId);
  }

  if (action === UNDO_ORGANIZE_ACTION) {
    if (!Number.isInteger(message.windowId) || !message.recordId) {
      throw new Error('请在需要撤回的窗口重新打开弹窗');
    }
    return runWindowGrouping(message.windowId, () => TabGodUndo.restore(message.windowId, message.recordId));
  }

  if (action === 'scan-duplicates') {
    return scanDuplicateTabs(message.windowId);
  }

  if (action === 'close-selected-duplicates') {
    return closeSelectedDuplicateTabs(message.windowId, message.groups);
  }

  if (action === 'close-search-result-tab') {
    return closeSearchResultTab(message.tabId, message.expectedUrl);
  }

  if (action === 'toggle-priority-group') {
    return togglePriorityGroup(message.groupKey);
  }

  if (action === 'move-priority-group') {
    return movePriorityGroup(message.groupKey, message.direction, message.adjacentGroupKey);
  }

  if (action === 'create-group-rule') {
    return createGroupRule(message.rule, message.selectedGroupKey);
  }

  if (action === 'update-group-rule') {
    return updateGroupRule(message.ruleId, message.rule);
  }

  if (action === 'delete-group-rule') {
    return deleteGroupRule(message.ruleId);
  }

  if (action === 'move-group-rule') {
    return moveGroupRule(message.ruleId, message.direction);
  }

  if (action === 'update-settings') {
    return updateSettings(message.settings, message.windowId);
  }

  if (action === 'activate-tab') {
    return activateTabAcrossWindows(message.tabId);
  }

  if (action === 'restore-closed-session') {
    return restoreClosedSession(message.sessionId);
  }

  throw new Error('未知操作');
}
