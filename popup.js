const DEFAULT_COLOR_SCHEME = 'teal';
const COLOR_SCHEMES = Object.freeze({
  teal: '松石青',
  navy: '远山蓝',
  violet: '暮云紫',
  indigo: '星夜靛'
});

const state = {
  tabs: [],
  // 本次弹窗中已关闭的标签，不能被正在返回的旧窗口快照重新加回列表。
  closedTabIds: new Set(),
  recentlyClosedTabs: [],
  groups: [],
  settings: {
    minTabsPerGroup: 2,
    priorityGroups: [],
    groupRules: []
  },
  overview: {
    allTabCount: 0,
    windowCount: 0,
    duplicateCount: 0
  },
  duplicateReview: {
    // 扫描结果作为确认快照保存，避免用户勾选期间因刷新状态改变待关闭范围。
    visible: false,
    windowId: null,
    groups: [],
    selectedGroupKeys: new Set(),
    resultMessage: ''
  },
  currentWindowId: null,
  undoReadVersion: 0,
  openShortcut: '',
  query: '',
  visibleTabs: [],
  selectedIndex: 0,
  selectedResultKey: null,
  pendingClosedSelection: null,
  colorScheme: DEFAULT_COLOR_SCHEME,
  moreToolsVisible: false,
  busy: false,
  loadVersion: 0,
  recentlyClosedTabsLoaded: false,
  recentlyClosedTabsLoading: false,
  recentlyClosedTabsVersion: 0,
  managementLoaded: false,
  managementLoading: false,
  // 高级管理默认只展示摘要，用户点开某一项后再显示详情，避免低频操作同时占满弹窗。
  activeManagementPanel: '',
  duplicateOverviewScheduled: false,
  duplicateOverviewVersion: 0,
  sortHelpVisible: false,
  actionStatusResetTimer: null,
  ruleEditor: {
    // 表单状态放在前端本地，原因是未保存草稿不应污染 chrome.storage。
    visible: false,
    editingRuleId: '',
    draft: null,
    preview: null
  }
};

// 默认态只渲染最近 30 条，原因是首开弹窗要快；更多页面可通过搜索直接定位。
const DEFAULT_RECENT_RESULT_LIMIT = 30;
// 搜索结果最多渲染 100 条，原因是弹窗空间有限，过多 DOM 会影响键盘选择响应。
const SEARCH_RESULT_LIMIT = 100;
const RULE_PREVIEW_SAMPLE_LIMIT = 3;
const DUPLICATE_REVIEW_SCROLL_OPTIONS = { block: 'start', inline: 'nearest' };
const GROUPING = globalThis.TabGodGrouping;
const { ORGANIZE_TABS_ACTION, UNDO_ORGANIZE_ACTION, getOrganizeUndoKey } = GROUPING;
const POPUP_STORAGE_KEYS = {
  settings: GROUPING.SETTINGS_STORAGE_KEY,
  colorScheme: 'tabgod.colorScheme'
};

function sendMessage(action, payload = {}) {
  return chrome.runtime.sendMessage(Object.assign({ action }, payload)).then((response) => {
    if (!response || !response.ok) {
      throw Object.assign(new Error(response?.error || '操作失败'), { code: response?.code });
    }

    return response.payload;
  });
}

async function getPopupWindowId() {
  return state.currentWindowId ?? (await chrome.windows.getCurrent()).id;
}

function excludeClosedTabs(tabs) {
  return state.closedTabIds.size ? tabs.filter((tab) => !state.closedTabIds.has(tab.id)) : tabs;
}

function buildPopupTabSnapshots(tabs, context = {}) {
  const safeTabs = Array.isArray(tabs) ? tabs : [];
  const currentWindowId = Number.isInteger(context.currentWindowId) ? context.currentWindowId : null;
  // 分组键和显示名来自共享领域逻辑，弹窗这里只补充浏览器窗口和声音状态。
  const normalizedSettings = context.normalizedSettings || GROUPING.normalizeSettings(context.settings);
  const snapshots = GROUPING.buildTabSnapshotsFromNormalizedSettings(safeTabs, normalizedSettings);

  return snapshots.map((snapshot, index) => {
    const sourceTab = safeTabs[index] || {};
    const isCurrentWindow = Number.isInteger(sourceTab.windowId) && sourceTab.windowId === currentWindowId;

    return Object.assign({}, snapshot, {
      audible: Boolean(sourceTab.audible),
      windowId: Number.isInteger(sourceTab.windowId) ? sourceTab.windowId : null,
      isCurrentWindow,
      windowLabel: isCurrentWindow ? '当前窗口' : '其他窗口',
      lastAccessedAt: Number.isFinite(sourceTab.lastAccessed) ? sourceTab.lastAccessed : 0
    });
  });
}

function buildPopupOverview(allTabs) {
  const safeTabs = Array.isArray(allTabs) ? allTabs : [];
  const windowCount = new Set(safeTabs
    .map((tab) => tab.windowId)
    .filter((windowId) => Number.isInteger(windowId))).size;

  return {
    allTabCount: safeTabs.length,
    windowCount,
    duplicateCount: null
  };
}

async function loadPopupStateFromBrowser(options = {}) {
  const storedPromise = chrome.storage.local.get([
    POPUP_STORAGE_KEYS.settings,
    POPUP_STORAGE_KEYS.colorScheme
  ]).then((values) => {
    applyColorScheme(values[POPUP_STORAGE_KEYS.colorScheme]);
    return values;
  });
  const currentTabsPromise = chrome.tabs.query(options.currentWindowOnly
    ? { currentWindow: true }
    : { currentWindow: true, active: true });
  const [currentTabs, queriedTabs, stored] = await Promise.all([
    currentTabsPromise,
    options.currentWindowOnly ? currentTabsPromise : chrome.tabs.query({}),
    storedPromise
  ]);
  const currentWindowId = Number.isInteger(currentTabs[0] && currentTabs[0].windowId)
    ? currentTabs[0].windowId
    : null;
  const settings = GROUPING.normalizeSettings(stored[POPUP_STORAGE_KEYS.settings]);
  const allTabs = excludeClosedTabs(queriedTabs);

  return {
    tabs: buildPopupTabSnapshots(allTabs, { currentWindowId, normalizedSettings: settings }),
    recentlyClosedTabs: [],
    groups: [],
    overview: buildPopupOverview(allTabs),
    settings,
    colorScheme: normalizeColorScheme(stored[POPUP_STORAGE_KEYS.colorScheme]),
    currentWindowId
  };
}

const COMMAND_SHORTCUT_HINTS = [
  {
    commandName: '_execute_action',
    textId: 'openShortcutText',
    managementTextId: 'managementOpenShortcutText',
    containerId: 'openShortcutHint',
    actionLabel: '打开弹窗'
  },
  {
    commandName: ORGANIZE_TABS_ACTION,
    textId: 'organizeShortcutText',
    managementTextId: 'managementOrganizeShortcutText',
    containerId: 'organizeShortcutHint',
    actionLabel: '整理当前窗口'
  }
];

function renderCommandShortcut(commandName, shortcutText) {
  const hint = COMMAND_SHORTCUT_HINTS.find((item) => item.commandName === commandName);

  if (!hint) {
    return;
  }

  const container = hint.containerId ? document.getElementById(hint.containerId) : null;
  const displayText = shortcutText || '未设置';

  [hint.textId, hint.managementTextId].filter(Boolean).forEach((textId) => {
    const textElement = document.getElementById(textId);

    if (textElement) {
      textElement.textContent = displayText;
    }
  });

  if (container) {
    container.setAttribute('aria-label', `${hint.actionLabel}快捷键：${displayText}`);
  }
}

async function loadCommandShortcuts() {
  state.openShortcut = '';

  if (!chrome.commands || typeof chrome.commands.getAll !== 'function') {
    COMMAND_SHORTCUT_HINTS.forEach((hint) => renderCommandShortcut(hint.commandName, '读取失败'));
    return;
  }

  try {
    const commands = await chrome.commands.getAll();
    const shortcutMap = new Map((Array.isArray(commands) ? commands : []).map((command) => [
      command.name,
      command.shortcut || ''
    ]));
    state.openShortcut = shortcutMap.get('_execute_action') || '';

    COMMAND_SHORTCUT_HINTS.forEach((hint) => {
      renderCommandShortcut(hint.commandName, shortcutMap.get(hint.commandName) || '');
    });
  } catch (error) {
    // 快捷键提示是辅助信息，读取失败不能阻塞搜索和整理主流程。
    COMMAND_SHORTCUT_HINTS.forEach((hint) => renderCommandShortcut(hint.commandName, '读取失败'));
  }
}

function handlePopupShortcutKeydown(event) {
  if (event.isComposing) {
    return;
  }

  const shortcutParts = state.openShortcut.toLowerCase().split('+');
  const shortcutKey = shortcutParts.pop();
  const eventKeyAliases = { ' ': 'space', ',': 'comma', '.': 'period' };
  const eventKey = eventKeyAliases[event.key] || String(event.key || '').toLowerCase();

  if (
    !shortcutKey
    || eventKey !== shortcutKey
    || Boolean(event.altKey) !== shortcutParts.includes('alt')
    || Boolean(event.ctrlKey) !== (shortcutParts.includes('ctrl') || shortcutParts.includes('macctrl'))
    || Boolean(event.metaKey) !== (shortcutParts.includes('command') || shortcutParts.includes('search'))
    || Boolean(event.shiftKey) !== shortcutParts.includes('shift')
  ) {
    return;
  }

  event.preventDefault();
  window.close();
}

function resetRecentlyClosedTabsCache() {
  state.recentlyClosedTabs = [];
  state.recentlyClosedTabsLoaded = false;
  state.recentlyClosedTabsVersion += 1;
}

function invalidateRecentlyClosedTabs(renderOptions) {
  const selected = state.visibleTabs[state.selectedIndex];
  if (state.selectedResultKey !== null && selected?.resultType === GROUPING.RECENTLY_CLOSED_RESULT_TYPE) {
    // 等最新会话确认这个页面仍可恢复。若它真的消失，再用原位置选择相邻结果。
    state.pendingClosedSelection = {
      index: state.selectedIndex,
      result: { id: selected.id, windowTabIndex: selected.windowTabIndex }
    };
  }
  resetRecentlyClosedTabsCache();

  if (state.query && !state.recentlyClosedTabsLoading) {
    loadRecentlyClosedTabs();
  }

  renderTabs(renderOptions);
}

function bindRecentlyClosedSessionEvents() {
  if (
    chrome.sessions
    && chrome.sessions.onChanged
    && typeof chrome.sessions.onChanged.addListener === 'function'
  ) {
    // 浏览器或插件关闭、恢复标签后立即失效缓存，避免搜索继续展示已经过期的会话。
    chrome.sessions.onChanged.addListener(invalidateRecentlyClosedTabs);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  bindRecentlyClosedSessionEvents();
  chrome.storage.session.onChanged.addListener((changes) => {
    const change = changes[getOrganizeUndoKey(state.currentWindowId)];
    if (change) {
      state.undoReadVersion += 1;
      showUndoRecord(change.newValue);
    }
  });
  focusSearchInput();
  window.requestAnimationFrame(() => {
    // 两帧之间先留一次真实绘制机会，避免冷态 Chrome API 抢在静态界面之前。
    window.requestAnimationFrame(() => {
      loadCommandShortcuts();
      loadState({ progressive: true });
    });
  });
});

async function loadState(options = {}) {
  const loadVersion = ++state.loadVersion;
  setBusy(true);

  try {
    const data = await loadPopupStateFromBrowser({ currentWindowOnly: options.progressive });

    if (loadVersion !== state.loadVersion) {
      return;
    }

    state.tabs = data.tabs || [];
    state.currentWindowId = Number.isInteger(data.currentWindowId) ? data.currentWindowId : null;

    if (!state.managementLoaded) {
      state.groups = data.groups || [];
    }

    state.settings = data.settings || state.settings;
    state.overview = data.overview || state.overview;
    render();
    if (state.currentWindowId !== null) {
      loadUndoRecord(state.currentWindowId);
    }

    if (options.keepMoreToolsFocus) {
      focusMoreTools();
    } else if (options.keepDuplicateReviewFocus) {
      // 批量关闭后仍停留在确认结果上下文，避免刷新状态时把焦点带回搜索框。
      focusDuplicateReviewPanel();
    } else {
      focusSearchInput();
    }

    if (!options.keepStatus) {
      setStatus('');
    }

    if (options.progressive) {
      loadAllTabsAfterInitialRender(loadVersion);
    }

    if (state.moreToolsVisible) {
      await loadManagementState({ skipBusy: true, keepStatus: true });
    }

    if (!options.skipDuplicateOverview) {
      scheduleDuplicateOverviewLoad();
    }
  } catch (error) {
    if (loadVersion === state.loadVersion) {
      setStatus(error.message || '读取标签页失败');
    }
  } finally {
    if (loadVersion === state.loadVersion) {
      setBusy(false);
    }
  }
}

function loadAllTabsAfterInitialRender(loadVersion) {
  window.setTimeout(async () => {
    try {
      const allTabs = excludeClosedTabs(await chrome.tabs.query({}));

      if (loadVersion !== state.loadVersion) {
        return;
      }

      state.tabs = buildPopupTabSnapshots(allTabs, {
        currentWindowId: state.currentWindowId,
        normalizedSettings: state.settings
      });
      state.overview = Object.assign(buildPopupOverview(allTabs), {
        duplicateCount: state.overview.duplicateCount
      });
      renderOverview();
      renderTabs();
    } catch (error) {
      // 全窗口搜索只是首屏增强，读取失败时保留当前窗口结果。
    }
  }, 0);
}

function scheduleDuplicateOverviewLoad() {
  if (state.duplicateOverviewScheduled) {
    return;
  }

  state.duplicateOverviewScheduled = true;
  const run = () => {
    state.duplicateOverviewScheduled = false;
    loadDuplicateOverview();
  };

  if (typeof window.requestIdleCallback === 'function') {
    // 最多等半秒是为了避免弹窗生命周期太短时一直等不到空闲回调。
    window.requestIdleCallback(run, { timeout: 500 });
    return;
  }

  window.setTimeout(run, 0);
}

async function loadRecentlyClosedTabs() {
  if (state.recentlyClosedTabsLoaded || state.recentlyClosedTabsLoading) {
    return;
  }

  state.recentlyClosedTabsLoading = true;
  const requestVersion = state.recentlyClosedTabsVersion;
  let shouldRender = false;

  try {
    const payload = state.pendingClosedSelection ? { selectedResult: state.pendingClosedSelection.result } : {};
    const data = await sendMessage('get-recently-closed-tabs', payload);

    if (requestVersion !== state.recentlyClosedTabsVersion) {
      return;
    }

    state.recentlyClosedTabs = data.recentlyClosedTabs || [];
    state.recentlyClosedTabsLoaded = true;
    shouldRender = true;
  } catch (error) {
    if (requestVersion !== state.recentlyClosedTabsVersion) {
      return;
    }

    // 读取失败不能证明原会话已消失。保持原选择待确认，用户仍可另选已打开的页面。
    if (state.pendingClosedSelection !== null) {
      setStatus('暂时无法读取最近关闭记录，请重新选择结果');
    }
    shouldRender = true;
  } finally {
    state.recentlyClosedTabsLoading = false;

    if (shouldRender) {
      renderTabs();
    }

    if (requestVersion !== state.recentlyClosedTabsVersion && state.query) {
      // 请求期间会话发生变化时重新读取，避免旧请求在最后一刻覆盖刚刚失效的缓存。
      loadRecentlyClosedTabs();
    }
  }
}

async function loadManagementState(options = {}) {
  if (state.managementLoading) {
    return;
  }

  state.managementLoading = true;

  if (!options.skipBusy) {
    setBusy(true);
  }

  try {
    const data = await sendMessage('get-management-state', { windowId: state.currentWindowId });
    state.groups = data.groups || [];
    state.settings = data.settings || state.settings;
    state.managementLoaded = true;
    renderSettings();
    renderGroupRules();
    renderGroupRuleForm();
    renderGroups();
    renderManagementOverview();
    renderMoreTools();
  } catch (error) {
    if (!options.keepStatus) {
      setStatus(error.message || '读取高级管理失败');
    }
  } finally {
    state.managementLoading = false;

    if (!options.skipBusy) {
      setBusy(false);
    }
  }
}

async function loadDuplicateOverview() {
  const version = ++state.duplicateOverviewVersion;
  try {
    const data = await sendMessage('get-duplicate-overview', { windowId: state.currentWindowId });
    if (version !== state.duplicateOverviewVersion) {
      return;
    }
    state.overview = Object.assign({}, state.overview, {
      duplicateCount: Number(data.duplicateCount) || 0
    });
    renderOverview();
  } catch (error) {
    if (version !== state.duplicateOverviewVersion) {
      return;
    }
    // 重复数量只用于轻提示，失败不应该影响一键整理主路径。
    const duplicateHint = document.getElementById('duplicateHintText');
    duplicateHint.textContent = '';
    duplicateHint.hidden = true;
    duplicateHint.classList.add('is-hidden');
  }
}

function bindEvents() {
  document.addEventListener('keydown', handlePopupShortcutKeydown);
  document.getElementById('organizeButton').addEventListener('click', () => runAction(ORGANIZE_TABS_ACTION));
  document.getElementById('undoOrganizeButton').addEventListener('click', (event) =>
    runAction(UNDO_ORGANIZE_ACTION, { recordId: event.currentTarget.dataset.recordId })
  );
  document.getElementById('scanDuplicatesButton').addEventListener('click', scanDuplicates);
  document.getElementById('duplicateHintText').addEventListener('click', scanDuplicates);
  document.getElementById('saveGroupThresholdButton').addEventListener('click', saveGroupThreshold);
  document.getElementById('closeSelectedDuplicatesButton').addEventListener('click', closeSelectedDuplicates);
  document.getElementById('rescanDuplicatesButton').addEventListener('click', scanDuplicates);
  document.getElementById('cancelDuplicateReviewButton').addEventListener('click', () => {
    state.duplicateReview.visible = false;
    state.duplicateReview.windowId = null;
    state.duplicateReview.groups = [];
    state.duplicateReview.selectedGroupKeys.clear();
    state.duplicateReview.resultMessage = '';
    renderDuplicateReview();
  });
  document.getElementById('searchInput').addEventListener('input', (event) => {
    const query = normalizeSearchText(event.target.value);
    if (query === state.query) {
      return;
    }
    state.query = query;
    state.selectedIndex = 0;
    state.selectedResultKey = null;
    state.pendingClosedSelection = null;
    renderOverview();
    renderTabs();
    if (state.query) {
      loadRecentlyClosedTabs();
    }
  });
  document.getElementById('searchInput').addEventListener('keydown', handleSearchKeydown);
  document.getElementById('searchResultList').addEventListener('keydown', handleSearchResultListKeydown);
  document.getElementById('searchResultList').addEventListener('focusin', syncSelectedIndexFromSearchResultFocus);
  document.getElementById('sortHelpButton').addEventListener('click', toggleSortHelp);
  document.getElementById('moreToolsButton').addEventListener('click', toggleMoreTools);
  document.querySelectorAll('input[name="colorScheme"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked) {
        updateColorScheme(input.value);
      }
    });
  });
  document.getElementById('openShortcutSettingsButton').addEventListener('click', openShortcutSettings);
  document.querySelectorAll('[data-management-panel-button]').forEach((button) => {
    button.addEventListener('click', () => toggleManagementPanel(button.dataset.managementPanelButton));
  });
  document.getElementById('newGroupRuleButton').addEventListener('click', openNewGroupRuleForm);
  document.getElementById('groupRuleForm').addEventListener('submit', saveGroupRule);
  document.getElementById('refreshRulePreviewButton').addEventListener('click', loadRuleMatchPreview);
  document.getElementById('cancelGroupRuleButton').addEventListener('click', closeGroupRuleForm);
  document.getElementById('addRuleConditionButton').addEventListener('click', addRuleCondition);
  document.getElementById('addRuleGroupButton').addEventListener('click', addRuleConditionGroup);
  document.getElementById('groupRuleNameInput').addEventListener('input', updateRuleDraftFromForm);
  document.getElementById('groupRuleTargetTitleInput').addEventListener('input', updateRuleDraftFromForm);
  document.getElementById('groupRuleThresholdInput').addEventListener('input', updateRuleDraftFromForm);
  document.getElementById('groupRuleEnabledInput').addEventListener('change', updateRuleDraftFromForm);
}

function showUndoRecord(record) {
  const button = document.getElementById('undoOrganizeButton');
  button.dataset.recordId = record?.id || '';
  button.hidden = !record;
}

async function loadUndoRecord(windowId) {
  const version = ++state.undoReadVersion;
  const key = getOrganizeUndoKey(windowId);
  try {
    const stored = await chrome.storage.session.get(key);
    if (version === state.undoReadVersion) {
      showUndoRecord(stored[key]);
    }
  } catch (error) {
    if (version === state.undoReadVersion) {
      setActionStatus(`无法读取撤回记录：${error.message}`, { error: true });
    }
  }
}

async function runAction(action, payload = {}, options = {}) {
  if (action === ORGANIZE_TABS_ACTION) {
    setMainActionLabel('正在整理...');
    setActionStatus('正在整理当前窗口...');
  }

  setBusy(true);

  try {
    if (action === ORGANIZE_TABS_ACTION || action === UNDO_ORGANIZE_ACTION) {
      payload = { ...payload, windowId: await getPopupWindowId() };
    }
    const result = await sendMessage(action, payload);
    const message = formatActionResult(action, result);
    setStatus(message);

    if (action === ORGANIZE_TABS_ACTION) {
      const partiallyFailed = result.failedMoveCount > 0 || result.failedGroupCount > 0;
      const hasWarning = partiallyFailed || Boolean(result.undoWarning);
      setMainActionLabel(partiallyFailed ? '部分完成' : '已整理');
      setActionStatus(message, { success: !hasWarning, error: hasWarning });
      resetMainActionLabelLater();
    } else if (action === UNDO_ORGANIZE_ACTION) {
      setActionStatus(message, { error: result.partial, success: !result.partial });
    }

    if (options.refresh !== false) {
      // 操作后的刷新不能覆盖结果提示，否则用户看不到批量操作到底处理了多少标签。
      await loadState(Object.assign({ keepStatus: true }, options.loadStateOptions || {}));
    }

    return result;
  } catch (error) {
    const message = error.message || '操作失败';
    setStatus(message);

    if (action === ORGANIZE_TABS_ACTION || action === UNDO_ORGANIZE_ACTION) {
      setMainActionLabel('整理当前窗口');
      setActionStatus(message, { error: true });
    }

    return null;
  } finally {
    setBusy(false);
  }
}

async function scanDuplicates() {
  setBusy(true);

  try {
    const result = await sendMessage('scan-duplicates', { windowId: state.currentWindowId });
    state.duplicateReview.visible = true;
    state.duplicateReview.windowId = Number.isInteger(result.windowId) ? result.windowId : null;
    state.duplicateReview.groups = result.groups || [];
    state.duplicateReview.selectedGroupKeys = new Set(state.duplicateReview.groups.map((group) => group.duplicateKey));
    state.duplicateReview.resultMessage = '';
    renderDuplicateReview();
    focusDuplicateReviewPanel();

    if (state.duplicateReview.groups.length === 0) {
      state.duplicateReview.resultMessage = '没有发现可关闭的重复标签';
      renderDuplicateReview();
      focusDuplicateReviewPanel();
      setStatus('没有发现可关闭的重复标签');
      setActionStatus('没有发现可关闭的重复标签');
    } else {
      const closeCount = state.duplicateReview.groups.reduce((total, group) => total + group.closeCount, 0);
      setStatus(`发现 ${closeCount} 个可关闭重复标签，请确认后关闭`);
      setActionStatus(`发现 ${closeCount} 个可关闭重复标签，请在下方确认`);
    }
  } catch (error) {
    setStatus(error.message || '扫描重复标签失败');
    setActionStatus(error.message || '扫描重复标签失败', { error: true });
  } finally {
    setBusy(false);
  }
}

async function closeSelectedDuplicates() {
  const selectedGroups = state.duplicateReview.groups.filter((group) => {
    return state.duplicateReview.selectedGroupKeys.has(group.duplicateKey);
  });
  const selectedCloseCount = selectedGroups.reduce((total, group) => total + group.closeCount, 0);

  if (selectedCloseCount === 0 || !Number.isInteger(state.duplicateReview.windowId)) {
    setStatus('没有勾选要关闭的重复标签');
    return;
  }

  setBusy(true);

  try {
    const result = await sendMessage('close-selected-duplicates', {
      windowId: state.duplicateReview.windowId,
      // 同时提交扫描时的重复组和候选编号，后台只会关闭原确认快照与当前状态的交集。
      groups: selectedGroups.map((group) => ({
        duplicateKey: group.duplicateKey,
        keepTabId: group.keepTabId,
        closeTabIds: group.closeTabIds
      }))
    });
    const skippedCount = result.skippedCount || 0;
    const failedCount = result.failedCount || 0;
    const resultMessage = `已关闭 ${result.closedCount} 个重复标签，安全跳过 ${skippedCount} 个，失败 ${failedCount} 个`;
    state.duplicateReview.visible = true;
    state.duplicateReview.windowId = null;
    state.duplicateReview.groups = [];
    state.duplicateReview.selectedGroupKeys.clear();
    state.duplicateReview.resultMessage = resultMessage;
    setStatus(resultMessage);
    setActionStatus(resultMessage, { success: failedCount === 0, error: failedCount > 0 });
    invalidateRecentlyClosedTabs();
    await loadState({ keepStatus: true, keepDuplicateReviewFocus: true });
  } catch (error) {
    setStatus(error.message || '关闭重复标签失败');
    setActionStatus(error.message || '关闭重复标签失败', { error: true });
  } finally {
    setBusy(false);
  }
}

async function openSearchResult(result) {
  if (!result) {
    setStatus('没有可打开的标签页');
    return;
  }

  if (result.resultType === GROUPING.RECENTLY_CLOSED_RESULT_TYPE) {
    if (!result.sessionId) {
      setStatus('历史标签无效');
      return;
    }

    const restoreResult = await runAction('restore-closed-session', { sessionId: result.sessionId }, { refresh: false });

    if (restoreResult) {
      invalidateRecentlyClosedTabs();
    }
    return;
  }

  if (isCurrentPage(result)) {
    const message = '已在当前页';
    setStatus(message);
    document.getElementById('quickStatusText').textContent = message;
    return;
  }

  if (!Number.isInteger(result.id)) {
    setStatus('目标标签无效');
    return;
  }

  await runAction('activate-tab', { tabId: result.id }, { refresh: false });
}

function isCurrentPage(tab) {
  return Boolean(tab && tab.active && tab.isCurrentWindow);
}

function canCloseSearchResultTab(tab) {
  if (!tab) {
    return false;
  }

  const resultType = tab && tab.resultType ? tab.resultType : 'open';

  return resultType === 'open'
    && Number.isInteger(tab.id)
    && tab.pinned !== true
    && !isCurrentPage(tab)
    && tab.audible !== true;
}

function getSearchResultDisplayName(tab) {
  if (tab && tab.title) {
    return tab.title;
  }

  if (tab && tab.url) {
    return tab.url;
  }

  return '未命名标签页';
}

function getSearchResultGroupLabel(tab) {
  const groupKey = String(tab && tab.groupKey ? tab.groupKey : '').trim();
  const groupTitle = String(tab && tab.groupTitle ? tab.groupTitle : '').trim();

  if (groupKey && !groupKey.startsWith(GROUPING.CUSTOM_GROUP_KEY_PREFIX)) {
    // 搜索结果需要完整主域名帮助区分不同后缀，不能沿用原生分组的短标题。
    return groupKey;
  }

  return groupTitle || groupKey.slice(GROUPING.CUSTOM_GROUP_KEY_PREFIX.length) || '其他';
}

function handleSearchResultNavigationKeydown(event, options = {}) {
  // 输入法的方向键和确认键属于选字操作，不应同时选择或打开标签。
  if (event.isComposing) {
    return false;
  }

  const visibleTabs = state.visibleTabs;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    selectSearchResult(state.selectedIndex + 1, options.focusSelectedResult);
    return true;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    selectSearchResult(state.selectedIndex - 1, options.focusSelectedResult);
    return true;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    if (state.pendingClosedSelection !== null) {
      return true;
    }
    const selectedTab = getSearchResultTabFromNavigationEvent(event, visibleTabs);

    if (!selectedTab) {
      setStatus('没有可切换的标签页');
      return;
    }

    openSearchResult(selectedTab);
    return true;
  }

  return false;
}

function handleSearchKeydown(event) {
  return handleSearchResultNavigationKeydown(event);
}

function handleSearchResultListKeydown(event) {
  if (event.isComposing) {
    return false;
  }

  const closeButton = event.target && typeof event.target.closest === 'function'
    ? event.target.closest('.quick-result-close-button')
    : null;

  if (closeButton) {
    if (event.key === 'Enter') {
      // 关闭按钮的回车要保留原生点击语义，避免把关闭动作变成列表导航。
      return;
    }

    syncSelectedIndexFromSearchResultElement(closeButton);
  }

  syncSelectedIndexFromSearchResultFocus(event);
  return handleSearchResultNavigationKeydown(event, { focusSelectedResult: true });
}

function selectSearchResult(index, shouldFocus) {
  const tabList = document.getElementById('searchResultList');
  const items = tabList ? tabList.querySelectorAll('.quick-result-item') : [];
  const selectedIndex = clampSelectedIndex(index, state.visibleTabs.length);
  if (selectedIndex < 0 && state.pendingClosedSelection !== null) {
    return;
  }
  state.pendingClosedSelection = null;
  state.selectedResultKey = getSearchResultKey(state.visibleTabs[selectedIndex]);

  if (items.length !== state.visibleTabs.length) {
    state.selectedIndex = selectedIndex;
    renderTabs();
    if (shouldFocus) {
      focusSelectedSearchResult();
    }
    return;
  }

  const previousItem = items[state.selectedIndex];
  const selectedItem = items[selectedIndex];

  if (previousItem) {
    previousItem.classList.remove('is-selected');
  }

  state.selectedIndex = selectedIndex;

  if (selectedItem) {
    selectedItem.classList.add('is-selected');
    if (typeof selectedItem.scrollIntoView === 'function') {
      selectedItem.scrollIntoView({ block: 'nearest' });
    }
  }

  if (shouldFocus) {
    focusSelectedSearchResult();
  }
}

function getSearchResultIndexFromElement(element) {
  if (!element || typeof element.closest !== 'function') {
    return -1;
  }

  const focusedItem = element.closest('.quick-result-item');

  if (!focusedItem || !focusedItem.parentElement) {
    return -1;
  }

  // 结果项本身是列表的直接子节点，直接在父节点里计算位置可以避免重复维护索引缓存。
  return Array.prototype.indexOf.call(focusedItem.parentElement.children, focusedItem);
}

function syncSelectedIndexFromSearchResultElement(element) {
  const focusedIndex = getSearchResultIndexFromElement(element);

  if (!Number.isInteger(focusedIndex) || focusedIndex < 0) {
    return null;
  }

  // 焦点可能通过 Tab 直接进入列表里的按钮，这里同步选中项，确保回车打开的始终是当前焦点项。
  selectSearchResult(focusedIndex, false);
  return state.visibleTabs[state.selectedIndex] || null;
}

function getSearchResultKey(tab) {
  return tab ? `${tab.resultType || 'open'}:${tab.id}` : null;
}

function syncSelectedIndexFromSearchResultFocus(event) {
  if (!event || !event.target) {
    return null;
  }

  return syncSelectedIndexFromSearchResultElement(event.target);
}

function getSearchResultTabFromNavigationEvent(event, visibleTabs) {
  const focusedTab = syncSelectedIndexFromSearchResultFocus(event);

  if (focusedTab) {
    return focusedTab;
  }

  return visibleTabs[state.selectedIndex];
}

async function closeSearchResultTab(tab, event) {
  if (event && typeof event.stopPropagation === 'function') {
    event.stopPropagation();
  }

  syncSelectedIndexFromSearchResultElement(event && (event.currentTarget || event.target));

  if (!canCloseSearchResultTab(tab)) {
    // 关闭入口只给普通可关闭标签，受保护标签保持在结果列表里，避免焦点被带回搜索框。
    setStatus('该标签受保护，未关闭');
    focusSelectedSearchResult();
    return;
  }

  try {
    const result = await sendMessage('close-search-result-tab', { tabId: tab.id, expectedUrl: tab.url });
    if (result.changedTab) {
      const [updated] = buildPopupTabSnapshots([result.changedTab], {
        currentWindowId: state.currentWindowId, normalizedSettings: state.settings
      });
      state.tabs = state.tabs.map((item) => item.id === updated.id ? updated : item);
      renderTabs();
      setStatus(result.changedTab.pendingUrl ? '页面正在跳转，请稍后核对再关闭' : '页面已变化，请核对更新后的结果再关闭');
      focusSelectedSearchResult();
      await loadDuplicateOverview();
      return;
    }
    const closedTabId = Number.isInteger(result.closedTabId) ? result.closedTabId : tab.id;
    const displayName = result.title || getSearchResultDisplayName(tab);

    state.closedTabIds.add(closedTabId);
    state.tabs = excludeClosedTabs(state.tabs);
    state.overview = buildPopupOverview(state.tabs);
    const remainingVisibleCount = state.visibleTabs.filter((item) => item.id !== closedTabId).length;
    state.selectedIndex = clampSelectedIndexAfterClose(state.selectedIndex, remainingVisibleCount);
    renderOverview();
    renderTabs();
    setStatus(`已关闭：${displayName}`);
    focusSelectedSearchResult();
    await loadDuplicateOverview();
  } catch (error) {
    setStatus(error && error.message ? error.message : '关闭失败，请稍后重试');
    focusSelectedSearchResult();
  }
}

async function toggleMoreTools() {
  state.moreToolsVisible = !state.moreToolsVisible;
  renderMoreTools();

  if (state.moreToolsVisible && !state.managementLoaded) {
    await loadManagementState();
    focusMoreTools();
  }
}

async function openShortcutSettings() {
  try {
    await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  } catch (error) {
    setStatus('无法打开快捷键设置，请在地址栏输入 chrome://extensions/shortcuts');
  }
}

function toggleSortHelp() {
  state.sortHelpVisible = !state.sortHelpVisible;
  renderSortHelp();
}

function getSortHelpText(query = state.query) {
  if (!query) {
    return '最近使用按页面最近激活时间排序，当前窗口正在看的页面不会占用列表位置。';
  }

  return '搜索只匹配标签页标题和网址，并先按文本匹配质量排序：标题完全匹配最高，标题连续命中优先，网址连续命中次之，至少三个非连续 ASCII 字符只作低分兜底；多关键词需要全部命中，并按每个词的命中质量计分。文本分相同时已打开标签优先，当前页在同分的已打开结果中排在其他页面之后，再按最近使用或关闭时间排序。';
}

function renderSortHelp() {
  const button = document.getElementById('sortHelpButton');
  const helpText = document.getElementById('sortHelpText');

  button.setAttribute('aria-expanded', state.sortHelpVisible ? 'true' : 'false');
  helpText.textContent = getSortHelpText(state.query);
  helpText.classList.toggle('is-hidden', !state.sortHelpVisible);
  helpText.hidden = !state.sortHelpVisible;
}

function renderMoreTools() {
  const section = document.getElementById('moreToolsSection');
  const button = document.getElementById('moreToolsButton');

  section.classList.toggle('is-hidden', !state.moreToolsVisible);
  section.hidden = !state.moreToolsVisible;
  button.textContent = state.moreToolsVisible ? '收起高级管理' : '高级管理';
  button.setAttribute('aria-expanded', state.moreToolsVisible ? 'true' : 'false');

  if (state.moreToolsVisible && typeof section.scrollIntoView === 'function') {
    // 高级管理在结果列表下方，展开后滚入视野，避免用户误以为点击没有反应。
    section.scrollIntoView({ block: 'nearest' });
  }
}

function toggleManagementPanel(panelName) {
  const nextPanelName = state.activeManagementPanel === panelName ? '' : panelName;
  state.activeManagementPanel = nextPanelName;
  renderManagementOverview();

  if (!nextPanelName) {
    return;
  }

  const panel = document.querySelector(`[data-management-panel="${nextPanelName}"]`);

  if (panel && typeof panel.scrollIntoView === 'function') {
    // 高级管理位于弹窗底部，展开具体面板后滚到最近位置可以避免用户误以为没有响应。
    panel.scrollIntoView({ block: 'nearest' });
  }
}

function renderManagementOverview() {
  const rules = state.settings.groupRules || [];
  const starredGroupCount = state.groups.filter((group) => group.starred).length;
  const summaries = [
    {
      key: 'appearance',
      textId: 'managementAppearanceSummaryText',
      text: `当前：${COLOR_SCHEMES[state.colorScheme]}`
    },
    {
      key: 'shortcuts',
      textId: 'managementShortcutsSummaryText',
      text: '查看与修改 2 项快捷键'
    },
    {
      key: 'rules',
      textId: 'managementRulesSummaryText',
      text: `全局阈值 ${state.settings.minTabsPerGroup || 2}，已有 ${rules.length} 条规则`
    },
    {
      key: 'priority',
      textId: 'managementPrioritySummaryText',
      text: state.groups.length > 0 ? `已设 ${starredGroupCount} 个优先分组，共 ${state.groups.length} 个分组` : '当前窗口还没有可整理分组'
    }
  ];

  summaries.forEach((summary) => {
    const isActive = state.activeManagementPanel === summary.key;
    const button = document.querySelector(`[data-management-panel-button="${summary.key}"]`);
    const panel = document.querySelector(`[data-management-panel="${summary.key}"]`);
    const text = document.getElementById(summary.textId);

    if (text) {
      text.textContent = summary.text;
    }

    if (button) {
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    }

    if (panel) {
      panel.classList.toggle('is-hidden', !isActive);
      // 同步 hidden 是为了让收起的低频面板不被辅助技术误读。
      panel.hidden = !isActive;
    }
  });
}

function focusMoreTools() {
  const section = document.getElementById('moreToolsSection');
  const button = document.getElementById('moreToolsButton');

  if (typeof button.focus === 'function') {
    // 高级管理内操作刷新后保留焦点，避免用户刚完成动作就被带回顶部主入口。
    button.focus();
  }

  if (state.moreToolsVisible && section && typeof section.scrollIntoView === 'function') {
    section.scrollIntoView({ block: 'nearest' });
  }
}

function focusDuplicateReviewPanel() {
  const section = document.getElementById('duplicateReviewSection');

  if (!state.duplicateReview.visible || !section) {
    return;
  }

  if (typeof section.scrollIntoView === 'function') {
    // 重复清理是用户下一步主任务，顶部对齐能避免确认信息落在弹窗下半部分。
    section.scrollIntoView(DUPLICATE_REVIEW_SCROLL_OPTIONS);
  }

  if (typeof section.focus === 'function') {
    // 面板本身只接受程序聚焦，原因是用户需要被带到确认上下文，但不应增加 Tab 导航停靠点。
    section.focus({ preventScroll: true });
  }
}

async function saveGroupThreshold() {
  const input = document.getElementById('minTabsPerGroupInput');
  const minTabsPerGroup = Number(input.value);

  if (!Number.isInteger(minTabsPerGroup) || minTabsPerGroup < 1) {
    setStatus('分组阈值必须是不小于 1 的整数');
    return;
  }

  setBusy(true);

  try {
    const result = await sendMessage('update-settings', {
      settings: { minTabsPerGroup }, windowId: await getPopupWindowId()
    });
    state.settings = result.settings || state.settings;
    const savedMessage = `已保存分组阈值：至少 ${state.settings.minTabsPerGroup} 个标签`;
    if (result.groupError) {
      renderSettings();
      renderManagementOverview();
      setStatus(`${savedMessage}，当前窗口分组未完成：${result.groupError}`);
      return;
    }
    const groupStatus = result.failedGroupCount > 0
      ? `${result.failedGroupCount} 处分组调整失败` : '已重新梳理当前窗口分组';
    setStatus([savedMessage, groupStatus, result.undoWarning].filter(Boolean).join('，'));
    await loadState({ keepStatus: true, keepMoreToolsFocus: true });
  } catch (error) {
    setStatus(error.message || '保存分组阈值失败');
  } finally {
    setBusy(false);
  }
}

function render() {
  renderSettings();
  renderOverview();
  if (state.moreToolsVisible || state.managementLoaded) {
    renderGroupRules();
    renderGroupRuleForm();
    renderGroups();
    renderManagementOverview();
  }
  renderDuplicateReview();
  renderTabs();
  renderMoreTools();
}

function focusSearchInput() {
  const searchInput = document.getElementById('searchInput');

  if (searchInput && typeof searchInput.focus === 'function') {
    // 弹窗打开后通常先找已有页面，自动聚焦可以减少一次无意义点击。
    searchInput.focus();
  }
}

function renderSettings() {
  document.getElementById('minTabsPerGroupInput').value = state.settings.minTabsPerGroup || 2;
}

function normalizeColorScheme(value) {
  return Object.prototype.hasOwnProperty.call(COLOR_SCHEMES, value) ? value : DEFAULT_COLOR_SCHEME;
}

function applyColorScheme(value) {
  const colorScheme = normalizeColorScheme(value);
  state.colorScheme = colorScheme;
  document.documentElement.dataset.colorScheme = colorScheme;
  document.querySelectorAll('input[name="colorScheme"]').forEach((input) => {
    input.checked = input.value === colorScheme;
  });

  const summary = document.getElementById('managementAppearanceSummaryText');
  if (summary) {
    summary.textContent = `当前：${COLOR_SCHEMES[colorScheme]}`;
  }

  return colorScheme;
}

async function updateColorScheme(value) {
  const colorScheme = applyColorScheme(value);
  const status = document.getElementById('colorSchemeStatus');

  try {
    await chrome.storage.local.set({ [POPUP_STORAGE_KEYS.colorScheme]: colorScheme });
    status.textContent = `已切换为${COLOR_SCHEMES[colorScheme]}`;
  } catch (error) {
    status.textContent = '配色已临时切换，但未能保存';
  }
}

function createDefaultCondition() {
  return {
    type: 'condition',
    field: 'hostname',
    operator: 'contains',
    value: ''
  };
}

function createDefaultConditionGroup(logic = 'and') {
  return {
    type: 'group',
    logic,
    children: [createDefaultCondition()]
  };
}

function createDefaultGroupRuleDraft() {
  return {
    name: '',
    enabled: true,
    targetTitle: '',
    minTabsPerGroup: null,
    conditionTree: createDefaultConditionGroup('and')
  };
}

function formatGroupRuleThresholdText(minTabsPerGroup, globalMinTabsPerGroup) {
  const globalThreshold = Number(globalMinTabsPerGroup) || 2;

  if (!Number.isInteger(minTabsPerGroup) || minTabsPerGroup < 1) {
    return `使用全局阈值：至少 ${globalThreshold} 个标签`;
  }

  return `规则阈值：至少 ${minTabsPerGroup} 个标签`;
}

function formatGroupRuleCondition(condition) {
  const fieldLabelMap = {
    hostname: '域名',
    primaryDomain: '主域名',
    path: '路径',
    url: '网址',
    title: '标题'
  };
  const operatorLabelMap = {
    contains: '包含',
    equals: '等于',
    startsWith: '开头是'
  };

  return `${fieldLabelMap[condition.field] || condition.field}${operatorLabelMap[condition.operator] || condition.operator} ${condition.value || '未填写'}`;
}

function formatConditionTreeSummary(node, parentLogic) {
  if (!node) {
    return '未配置条件';
  }

  if (node.type === 'condition') {
    return formatGroupRuleCondition(node);
  }

  const separator = node.logic === 'or' ? ' 或 ' : ' 且 ';
  const children = node.children || [];
  const childParentLogic = children.length > 1 ? node.logic : parentLogic;
  const summary = children.map((child) => formatConditionTreeSummary(child, childParentLogic)).join(separator);
  if (parentLogic && parentLogic !== node.logic && children.length > 1) {
    return `（${summary}）`;
  }
  return summary;
}

function countDraftConditions(node) {
  if (!node) {
    return 0;
  }

  if (node.type === 'condition') {
    return 1;
  }

  return (node.children || []).reduce((total, child) => total + countDraftConditions(child), 0);
}

function formatGroupRuleSummary(rule) {
  const conditionText = formatConditionTreeSummary(rule.conditionTree);
  const thresholdText = formatGroupRuleThresholdText(rule.minTabsPerGroup, state.settings.minTabsPerGroup);
  const enabledText = rule.enabled ? '已启用' : '已停用，不参与匹配';

  return `${conditionText} · ${thresholdText} · ${enabledText}`;
}

function renderOverview() {
  const allTabCount = state.overview.allTabCount || state.overview.tabCount || 0;
  const windowCount = state.overview.windowCount || 1;
  const duplicateCount = state.overview.duplicateCount;
  const duplicateHint = document.getElementById('duplicateHintText');
  const hasDuplicates = Number.isFinite(duplicateCount) && duplicateCount > 0;

  document.getElementById('quickStatusText').textContent = `${allTabCount} 个标签 · ${windowCount} 个窗口`;
  duplicateHint.textContent = hasDuplicates ? `${duplicateCount} 个重复` : '';
  duplicateHint.hidden = !hasDuplicates;
  duplicateHint.classList.toggle('is-hidden', !hasDuplicates);
  duplicateHint.setAttribute('aria-label', hasDuplicates ? `发现 ${duplicateCount} 个重复标签，点击进入确认` : '没有重复标签提示');
}

function renderGroupRules() {
  const list = document.getElementById('groupRuleList');
  const rules = state.settings.groupRules || [];
  list.innerHTML = '';

  if (rules.length === 0) {
    list.appendChild(createEmptyState('还没有自定义分组规则'));
    return;
  }

  rules.forEach((rule, index) => {
    const item = document.createElement('article');
    const ruleSummary = formatGroupRuleSummary(rule);
    item.className = `group-rule-item${rule.enabled ? '' : ' is-disabled'}`;
    item.innerHTML = `
      <div class="group-rule-main">
        <strong title="${escapeHtml(rule.name)}">${escapeHtml(rule.name)}</strong>
        <span title="${escapeHtml(rule.targetTitle)}">归入：${escapeHtml(rule.targetTitle)}</span>
        <span title="${escapeHtml(ruleSummary)}">${escapeHtml(ruleSummary)}</span>
      </div>
      <div class="inline-actions group-rule-actions">
        <button type="button" data-action="toggle-rule" data-rule-id="${escapeHtml(rule.id)}">${rule.enabled ? '停用' : '启用'}</button>
        <button type="button" data-action="move-rule-up" data-rule-id="${escapeHtml(rule.id)}" data-static-disabled="${index === 0 ? 'true' : 'false'}" ${index === 0 ? 'disabled' : ''}>上移</button>
        <button type="button" data-action="move-rule-down" data-rule-id="${escapeHtml(rule.id)}" data-static-disabled="${index === rules.length - 1 ? 'true' : 'false'}" ${index === rules.length - 1 ? 'disabled' : ''}>下移</button>
        <button type="button" data-action="edit-rule" data-rule-id="${escapeHtml(rule.id)}">编辑</button>
        <button class="danger-button" type="button" data-action="delete-rule" data-rule-id="${escapeHtml(rule.id)}">删除</button>
      </div>
    `;
    list.appendChild(item);
  });

  list.querySelectorAll('button[data-rule-id]').forEach((button) => {
    button.addEventListener('click', () => handleGroupRuleAction(button.dataset.action, button.dataset.ruleId));
  });
}

function renderConditionGroup(group, path = []) {
  const isChildGroup = path.length > 0;
  const container = document.createElement('div');
  container.className = `condition-group${isChildGroup ? ' condition-group-child' : ''}`;
  container.innerHTML = `
    <div class="condition-group-header">
      <span>${isChildGroup ? '子条件组' : '顶层条件组'}</span>
      <select data-condition-path="${path.join('.')}" data-condition-action="logic">
        <option value="and" ${group.logic === 'and' ? 'selected' : ''}>满足全部</option>
        <option value="or" ${group.logic === 'or' ? 'selected' : ''}>满足任一</option>
      </select>
    </div>
  `;

  (group.children || []).forEach((child, index) => {
    const childPath = [...path, index];

    if (child.type === 'group') {
      container.appendChild(renderConditionGroup(child, childPath));
      return;
    }

    const row = document.createElement('div');
    row.className = 'condition-row';
    row.innerHTML = `
      <select data-condition-path="${childPath.join('.')}" data-condition-field="field">
        <option value="hostname" ${child.field === 'hostname' ? 'selected' : ''}>域名</option>
        <option value="primaryDomain" ${child.field === 'primaryDomain' ? 'selected' : ''}>主域名</option>
        <option value="path" ${child.field === 'path' ? 'selected' : ''}>路径</option>
        <option value="url" ${child.field === 'url' ? 'selected' : ''}>网址</option>
        <option value="title" ${child.field === 'title' ? 'selected' : ''}>标题</option>
      </select>
      <select data-condition-path="${childPath.join('.')}" data-condition-field="operator">
        <option value="contains" ${child.operator === 'contains' ? 'selected' : ''}>包含</option>
        <option value="equals" ${child.operator === 'equals' ? 'selected' : ''}>等于</option>
        <option value="startsWith" ${child.operator === 'startsWith' ? 'selected' : ''}>开头是</option>
      </select>
      <input type="text" data-condition-path="${childPath.join('.')}" data-condition-field="value" value="${escapeHtml(child.value || '')}" placeholder="必须填写匹配内容">
      <button type="button" data-remove-condition-path="${childPath.join('.')}">删除</button>
    `;
    container.appendChild(row);
  });

  if (isChildGroup) {
    const actions = document.createElement('div');
    actions.className = 'inline-actions condition-group-actions';
    actions.innerHTML = `
      <button type="button" data-add-condition-path="${path.join('.')}">添加条件</button>
      <button class="danger-button" type="button" data-remove-condition-path="${path.join('.')}">删除条件组</button>
    `;
    container.appendChild(actions);
  }

  return container;
}

function renderGroupRuleForm() {
  const form = document.getElementById('groupRuleForm');
  const draft = state.ruleEditor.draft || createDefaultGroupRuleDraft();
  const conditionList = document.getElementById('groupRuleConditionList');

  form.classList.toggle('is-hidden', !state.ruleEditor.visible);
  form.hidden = !state.ruleEditor.visible;

  if (!state.ruleEditor.visible) {
    return;
  }

  setRuleFormStatus('');
  document.getElementById('groupRuleNameInput').value = draft.name || '';
  document.getElementById('groupRuleTargetTitleInput').value = draft.targetTitle || '';
  renderRuleGroupChoices(draft.targetTitle);
  document.getElementById('groupRuleThresholdInput').value = Number.isInteger(draft.minTabsPerGroup) ? String(draft.minTabsPerGroup) : '';
  document.getElementById('groupRuleEnabledInput').checked = draft.enabled !== false;
  document.getElementById('groupRuleThresholdHelp').textContent = `当前全局：至少 ${state.settings.minTabsPerGroup || 2} 个标签。`;

  const previewName = draft.name || draft.targetTitle || '';
  document.getElementById('groupRuleNamePreview').textContent = previewName ? `保存后规则名称：${previewName}` : '未填写时会使用目标分组名。';

  conditionList.innerHTML = '';
  conditionList.appendChild(renderConditionGroup(draft.conditionTree || createDefaultConditionGroup('and')));
  bindConditionTreeEvents(conditionList);
  renderRuleMatchPreview();
}

function renderRuleGroupChoices(targetTitle) {
  const field = document.getElementById('groupRuleTargetChoiceField');
  const select = document.getElementById('groupRuleTargetChoice');
  const matches = state.ruleEditor.editingRuleId
    ? []
    : GROUPING.findCustomGroupsByTitle(state.settings.groupRules, targetTitle);
  const previousKey = select.value;
  field.hidden = matches.length < 2;
  field.classList.toggle('is-hidden', field.hidden);
  select.disabled = field.hidden;
  select.innerHTML = '';
  if (field.hidden) {
    return;
  }

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '请选择分组';
  select.appendChild(placeholder);
  for (const rule of matches) {
    const option = document.createElement('option');
    option.value = rule.targetGroupKey;
    option.textContent = `${rule.name}（${rule.targetGroupKey}）`;
    select.appendChild(option);
  }
  select.value = matches.some((rule) => rule.targetGroupKey === previousKey) ? previousKey : '';
}

function updateGroupRuleFormPreview() {
  if (!state.ruleEditor.visible || !state.ruleEditor.draft) {
    return;
  }

  const draft = state.ruleEditor.draft;
  const previewName = draft.name || draft.targetTitle || '';
  document.getElementById('groupRuleNamePreview').textContent = previewName ? `保存后规则名称：${previewName}` : '未填写时会使用目标分组名。';
  document.getElementById('groupRuleThresholdHelp').textContent = `当前全局：至少 ${state.settings.minTabsPerGroup || 2} 个标签。`;
  renderRuleMatchPreview();
}

async function loadRuleMatchPreview() {
  const editor = state.ruleEditor;
  const preview = {};
  editor.preview = preview;
  renderRuleMatchPreview();
  try {
    const windowId = await getPopupWindowId();
    const [tabs, stored] = await Promise.all([
      chrome.tabs.query({ windowId }),
      chrome.storage.local.get([POPUP_STORAGE_KEYS.settings])
    ]);
    if (editor.preview !== preview) {
      return;
    }
    const settings = GROUPING.normalizeSettings(stored[POPUP_STORAGE_KEYS.settings]);
    if (editor.editingRuleId) {
      const position = settings.groupRules.findIndex((rule) => rule.id === editor.editingRuleId);
      if (position < 0) {
        throw new Error('这条规则已被删除，请重新选择规则');
      }
      settings.groupRules = settings.groupRules.slice(0, position);
    }
    const names = new Map(settings.groupRules.map((rule) => [rule.id, rule.name]));
    // 草稿顺序之前的归属只随窗口或规则列表变化，输入条件时可以直接复用。
    preview.pages = tabs.filter((tab) => !tab.pinned).sort((a, b) => a.index - b.index).map((tab) => {
      const { ruleId } = GROUPING.getResolvedGroupInfoFromNormalizedSettings(tab, settings);
      return { tab, earlierRule: names.get(ruleId) };
    });
  } catch (error) {
    preview.error = error.message || '读取当前窗口失败，请刷新';
  }
  if (editor.preview === preview) {
    renderRuleMatchPreview();
  }
}

function appendRulePreviewList(container, label, pages) {
  if (!pages.length) {
    return;
  }
  const section = document.createElement('section');
  const heading = document.createElement('strong');
  heading.textContent = label;
  section.appendChild(heading);
  const makeList = (items) => {
    const list = document.createElement('ul');
    for (const { tab, earlierRule } of items) {
      const row = document.createElement('li');
      const url = GROUPING.getTabUrl(tab);
      const title = document.createElement('span');
      title.textContent = tab.title || '未命名标签';
      title.title = title.textContent;
      row.appendChild(title);
      if (earlierRule) {
        const reason = document.createElement('span');
        reason.textContent = `由「${earlierRule}」处理`;
        row.appendChild(reason);
      }
      const address = document.createElement('small');
      address.textContent = url;
      address.title = url;
      row.appendChild(address);
      list.appendChild(row);
    }
    return list;
  };
  section.appendChild(makeList(pages.slice(0, RULE_PREVIEW_SAMPLE_LIMIT)));
  if (pages.length > RULE_PREVIEW_SAMPLE_LIMIT) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `其余 ${pages.length - RULE_PREVIEW_SAMPLE_LIMIT} 页`;
    details.appendChild(summary);
    details.addEventListener('toggle', () => {
      if (details.open && details.childElementCount === 1) {
        details.appendChild(makeList(pages.slice(RULE_PREVIEW_SAMPLE_LIMIT)));
      }
    });
    section.appendChild(details);
  }
  container.appendChild(section);
}

function renderRuleMatchPreview() {
  const { draft, preview } = state.ruleEditor;
  const summary = document.getElementById('ruleMatchSummary');
  const list = document.getElementById('ruleMatchPages');
  list.textContent = '';
  if (!draft.enabled) {
    summary.textContent = '规则已停用，勾选启用可试算';
    return;
  }
  if (hasEmptyConditionValue(draft.conditionTree)) {
    summary.textContent = '请补全匹配条件';
    return;
  }
  if (!preview?.pages) {
    summary.textContent = preview?.error || '正在读取当前窗口';
    return;
  }
  const tree = GROUPING.normalizeConditionTree(draft.conditionTree);
  const effective = [];
  const earlier = [];
  for (const page of preview.pages) {
    if (GROUPING.doesConditionTreeMatchTab(tree, page.tab)) {
      (page.earlierRule ? earlier : effective).push(page);
    }
  }
  const total = effective.length + earlier.length;
  summary.textContent = total
    ? `符合条件 ${total} 页，本规则生效 ${effective.length} 页，前面的规则先匹配 ${earlier.length} 页`
    : '当前窗口没有符合条件的页面';
  appendRulePreviewList(list, '本规则生效', effective);
  appendRulePreviewList(list, '前面的规则先匹配', earlier);
}

function openNewGroupRuleForm() {
  state.activeManagementPanel = 'rules';
  state.ruleEditor.visible = true;
  state.ruleEditor.editingRuleId = '';
  state.ruleEditor.draft = createDefaultGroupRuleDraft();
  loadRuleMatchPreview();
  renderGroupRuleForm();
  renderManagementOverview();
}

function closeGroupRuleForm() {
  state.ruleEditor.visible = false;
  state.ruleEditor.editingRuleId = '';
  state.ruleEditor.draft = null;
  state.ruleEditor.preview = null;
  setRuleFormStatus('');
  renderGroupRuleForm();
}

function updateRuleDraftFromForm() {
  if (!state.ruleEditor.visible) {
    return;
  }

  const thresholdValue = document.getElementById('groupRuleThresholdInput').value;
  const targetTitle = document.getElementById('groupRuleTargetTitleInput').value.trim();
  if (targetTitle !== state.ruleEditor.draft.targetTitle) {
    renderRuleGroupChoices(targetTitle);
  }
  updateConditionTreeFromForm();

  state.ruleEditor.draft = {
    conditionTree: state.ruleEditor.draft.conditionTree || createDefaultConditionGroup('and'),
    name: document.getElementById('groupRuleNameInput').value.trim(),
    targetTitle,
    enabled: document.getElementById('groupRuleEnabledInput').checked,
    minTabsPerGroup: thresholdValue ? Number(thresholdValue) : null
  };

  // 输入过程中不能重渲染整张表单，否则条件值输入框会被替换，光标位置会丢失。
  updateGroupRuleFormPreview();
}

function getConditionNodeByPath(root, path) {
  return path.reduce((node, index) => {
    return node && node.children ? node.children[index] : null;
  }, root);
}

function removeConditionNodeByPath(root, path) {
  if (path.length === 0) {
    return;
  }

  const parent = getConditionNodeByPath(root, path.slice(0, -1));
  const index = path[path.length - 1];

  if (parent && Array.isArray(parent.children)) {
    parent.children.splice(index, 1);
  }
}

function parseConditionPath(value) {
  if (!value) {
    return [];
  }

  return value.split('.').filter(Boolean).map((item) => Number(item));
}

function updateConditionTreeFromForm() {
  if (!state.ruleEditor.draft) {
    return;
  }

  state.ruleEditor.draft.conditionTree = state.ruleEditor.draft.conditionTree || createDefaultConditionGroup('and');

  document.querySelectorAll('[data-condition-action="logic"]').forEach((input) => {
    const node = getConditionNodeByPath(state.ruleEditor.draft.conditionTree, parseConditionPath(input.dataset.conditionPath));

    if (node && node.type === 'group') {
      node.logic = input.value === 'or' ? 'or' : 'and';
    }
  });

  document.querySelectorAll('[data-condition-field]').forEach((input) => {
    const node = getConditionNodeByPath(state.ruleEditor.draft.conditionTree, parseConditionPath(input.dataset.conditionPath));

    if (node && node.type === 'condition') {
      node[input.dataset.conditionField] = input.value;
    }
  });
}

function addRuleConditionToPath(path = []) {
  updateRuleDraftFromForm();

  if (countDraftConditions(state.ruleEditor.draft.conditionTree) >= 8) {
    setStatus('每条规则最多 8 个条件');
    setRuleFormStatus('每条规则最多 8 个条件', { error: true });
    return;
  }

  const group = getConditionNodeByPath(state.ruleEditor.draft.conditionTree, path);

  if (group && group.type === 'group') {
    group.children.push(createDefaultCondition());
  }

  renderGroupRuleForm();
}

function addRuleCondition() {
  addRuleConditionToPath([]);
}

function addRuleConditionGroup() {
  updateRuleDraftFromForm();

  if (countDraftConditions(state.ruleEditor.draft.conditionTree) >= 8) {
    setRuleFormStatus('每条规则最多 8 个条件', { error: true });
    return;
  }

  state.ruleEditor.draft.conditionTree.children.push(createDefaultConditionGroup('or'));
  renderGroupRuleForm();
}

function removeRuleConditionByPath(path) {
  updateRuleDraftFromForm();
  removeConditionNodeByPath(state.ruleEditor.draft.conditionTree, path);
  renderGroupRuleForm();
}

function bindConditionTreeEvents(container) {
  container.querySelectorAll('[data-condition-path], [data-condition-action]').forEach((input) => {
    input.addEventListener('input', updateRuleDraftFromForm);
    input.addEventListener('change', updateRuleDraftFromForm);
  });
  container.querySelectorAll('[data-remove-condition-path]').forEach((button) => {
    button.addEventListener('click', () => removeRuleConditionByPath(parseConditionPath(button.dataset.removeConditionPath)));
  });
  container.querySelectorAll('[data-add-condition-path]').forEach((button) => {
    button.addEventListener('click', () => addRuleConditionToPath(parseConditionPath(button.dataset.addConditionPath)));
  });
}

function hasEmptyConditionValue(node) {
  if (!node) {
    return true;
  }

  if (node.type === 'condition') {
    return !String(node.value || '').trim();
  }

  return !Array.isArray(node.children) || node.children.length === 0 || node.children.some(hasEmptyConditionValue);
}

function buildRulePayloadFromDraft() {
  updateRuleDraftFromForm();
  const draft = state.ruleEditor.draft;
  const targetTitle = draft.targetTitle.trim();
  const name = draft.name.trim() || targetTitle;

  if (!targetTitle) {
    throw new Error('目标分组名不能为空');
  }

  if (!name) {
    throw new Error('规则名称不能为空');
  }

  if (draft.minTabsPerGroup !== null && (!Number.isInteger(draft.minTabsPerGroup) || draft.minTabsPerGroup < 1)) {
    throw new Error('规则分组阈值必须是不小于 1 的整数，或留空使用全局阈值');
  }

  if (countDraftConditions(draft.conditionTree) === 0) {
    throw new Error('至少需要一个匹配条件');
  }

  if (countDraftConditions(draft.conditionTree) > 8) {
    throw new Error('每条规则最多 8 个条件');
  }

  if (hasEmptyConditionValue(draft.conditionTree)) {
    throw new Error('匹配内容不能为空');
  }

  return {
    name,
    enabled: draft.enabled,
    targetTitle,
    minTabsPerGroup: draft.minTabsPerGroup,
    conditionTree: draft.conditionTree
  };
}

async function saveGroupRule(event) {
  event.preventDefault();
  const previousFocus = document.activeElement;
  setRuleFormStatus('正在保存分组规则...');
  setBusy(true);
  let savedRuleId;

  try {
    const rule = buildRulePayloadFromDraft();
    const action = state.ruleEditor.editingRuleId ? 'update-group-rule' : 'create-group-rule';
    const payload = state.ruleEditor.editingRuleId ? {
      ruleId: state.ruleEditor.editingRuleId,
      rule
    } : {
      rule
    };
    const groupChoice = document.getElementById('groupRuleTargetChoice');
    if (action === 'create-group-rule' && !groupChoice.disabled && groupChoice.value) {
      payload.selectedGroupKey = groupChoice.value;
    }
    const result = await sendMessage(action, payload);
    savedRuleId = result.rule.id;
    closeGroupRuleForm();
    await refreshGroupRuleViews(result.settings, formatActionResult(action, result));
  } catch (error) {
    if (error.code === GROUPING.GROUP_SELECTION_REQUIRED) {
      // 其他窗口可能刚改过规则，保留表单并用最新配置更新同名选项。
      await loadManagementState({ skipBusy: true, keepStatus: true });
    }
    setRuleFormStatus(error.message || '保存分组规则失败', { error: true });
    setStatus(error.message || '保存分组规则失败');
  } finally {
    setBusy(false);
    if (savedRuleId) {
      focusGroupRuleButton(savedRuleId, 'edit-rule', previousFocus);
    }
  }
}

async function handleGroupRuleAction(action, ruleId) {
  const rule = (state.settings.groupRules || []).find((item) => item.id === ruleId);

  if (!rule) {
    setStatus('没有找到分组规则');
    return;
  }

  if (action === 'edit-rule') {
    state.activeManagementPanel = 'rules';
    state.ruleEditor.visible = true;
    state.ruleEditor.editingRuleId = ruleId;
    state.ruleEditor.draft = {
      name: rule.name,
      enabled: rule.enabled,
      targetTitle: rule.targetTitle,
      minTabsPerGroup: rule.minTabsPerGroup,
      conditionTree: JSON.parse(JSON.stringify(rule.conditionTree || createDefaultConditionGroup('and')))
    };
    loadRuleMatchPreview();
    renderGroupRuleForm();
    renderManagementOverview();
    return;
  }

  if (action === 'delete-rule' && !window.confirm('删除后无法恢复，确定删除这条分组规则吗？')) {
    setStatus('已取消删除分组规则');
    return;
  }

  if (action === 'move-rule-up' || action === 'move-rule-down') {
    await moveGroupRuleWithoutReload(ruleId, action === 'move-rule-down' ? 'down' : 'up');
    return;
  }

  const messageMap = {
    'toggle-rule': ['update-group-rule', { ruleId, rule: { enabled: !rule.enabled } }],
    'delete-rule': ['delete-group-rule', { ruleId }]
  };
  const [messageAction, payload] = messageMap[action] || [];

  if (!messageAction) {
    return;
  }

  await applyGroupRuleMutationWithoutReload(messageAction, payload);
}

async function moveGroupRuleWithoutReload(ruleId, direction) {
  await applyGroupRuleMutationWithoutReload('move-group-rule', { ruleId, direction });
}

async function applyGroupRuleMutationWithoutReload(action, payload) {
  const previousFocus = document.activeElement;
  setBusy(true);

  try {
    const result = await sendMessage(action, payload);
    await refreshGroupRuleViews(result.settings, formatActionResult(action, result));
  } catch (error) {
    setStatus(error.message || '更新分组规则失败');
  } finally {
    setBusy(false);
    focusGroupRuleButton(payload.ruleId, previousFocus?.dataset.action, previousFocus);
  }
}

async function refreshGroupRuleViews(settings, message) {
  state.settings = settings;
  try {
    const windowId = await getPopupWindowId();
    const [tabs, management] = await Promise.all([
      chrome.tabs.query({}),
      sendMessage('get-management-state', { windowId })
    ]);
    const openTabs = excludeClosedTabs(tabs);
    state.settings = management.settings;
    state.tabs = buildPopupTabSnapshots(openTabs, { currentWindowId: windowId, normalizedSettings: management.settings });
    state.overview = { ...buildPopupOverview(openTabs), duplicateCount: state.overview.duplicateCount };
    state.groups = management.groups;
    state.managementLoaded = true;
    renderGroups();
    renderOverview();
    setStatus(message);
  } catch (error) {
    state.managementLoaded = false;
    setStatus(`${message}，分组预览刷新失败：${error.message}`);
  }
  renderGroupRules();
  renderManagementOverview();
  if (state.ruleEditor.visible) {
    loadRuleMatchPreview();
  }
  invalidateRecentlyClosedTabs({ scrollSelected: Boolean(state.query) });
}

function focusGroupRuleButton(ruleId, action, previousFocus) {
  if (!state.moreToolsVisible || state.activeManagementPanel !== 'rules' || state.query) {
    return;
  }
  // 只有焦点仍在原控件或因重绘回到页面时才恢复，保留用户在等待期间主动切换的焦点。
  if (document.activeElement !== previousFocus && document.activeElement !== document.body) {
    return;
  }
  const buttons = Array.from(document.getElementById('groupRuleList').querySelectorAll('button[data-rule-id]'))
    .filter((button) => button.dataset.ruleId === ruleId && !button.disabled);
  const target = buttons.find((button) => button.dataset.action === action)
    || buttons[0] || document.getElementById('newGroupRuleButton');
  target.focus();
}

function renderGroups() {
  const groupList = document.getElementById('groupList');
  groupList.innerHTML = '';

  if (state.groups.length === 0) {
    groupList.appendChild(createEmptyState('当前窗口还没有可整理的分组'));
    return;
  }

  const starredGroups = state.groups.filter((group) => group.starred);

  state.groups.forEach((group) => {
    const item = document.createElement('article');
    item.className = 'group-item';
    const groupTooltip = group.title === group.groupKey ? group.groupKey : `${group.title}（${group.groupKey}）`;
    const priorityIndex = starredGroups.findIndex((item) => item.groupKey === group.groupKey);
    const canMoveUp = priorityIndex > 0;
    const canMoveDown = priorityIndex >= 0 && priorityIndex < starredGroups.length - 1;
    const moveButtons = group.starred ? `
        <button
          class="group-order-button"
          type="button"
          data-action="move-priority-up"
          data-group-key="${escapeHtml(group.groupKey)}"
          data-adjacent-group-key="${escapeHtml(starredGroups[priorityIndex - 1]?.groupKey)}"
          data-static-disabled="${canMoveUp ? 'false' : 'true'}"
          ${canMoveUp ? '' : 'disabled'}
          title="上移优先分组"
          aria-label="上移优先分组"
        >↑</button>
        <button
          class="group-order-button"
          type="button"
          data-action="move-priority-down"
          data-group-key="${escapeHtml(group.groupKey)}"
          data-adjacent-group-key="${escapeHtml(starredGroups[priorityIndex + 1]?.groupKey)}"
          data-static-disabled="${canMoveDown ? 'false' : 'true'}"
          ${canMoveDown ? '' : 'disabled'}
          title="下移优先分组"
          aria-label="下移优先分组"
        >↓</button>` : '';

    item.innerHTML = `
      <div class="group-main">
        <span class="group-title" title="${escapeHtml(groupTooltip)}">${escapeHtml(group.title)}</span>
        <span class="group-meta">${group.tabCount} 个标签${group.starred ? ' · 优先' : ''}</span>
      </div>
      <div class="group-actions">
        ${moveButtons}
        <button
          class="star-button${group.starred ? ' is-active' : ''}"
          type="button"
          data-action="toggle-priority"
          data-group-key="${escapeHtml(group.groupKey)}"
          title="${group.starred ? '取消优先' : '设为优先'}"
          aria-label="${group.starred ? '取消优先分组' : '设为优先分组'}"
        >${group.starred ? '★' : '☆'}</button>
      </div>
    `;
    groupList.appendChild(item);
  });

  groupList.querySelectorAll('button[data-group-key]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action === 'move-priority-up' || button.dataset.action === 'move-priority-down'
        ? 'move-priority-group'
        : 'toggle-priority-group';
      const payload = { groupKey: button.dataset.groupKey };
      if (action === 'move-priority-group') {
        payload.direction = button.dataset.action === 'move-priority-down' ? 'down' : 'up';
        payload.adjacentGroupKey = button.dataset.adjacentGroupKey;
      }

      runAction(action, payload, {
        loadStateOptions: { keepMoreToolsFocus: true }
      });
    });
  });
}

function renderDuplicateReview() {
  const section = document.getElementById('duplicateReviewSection');
  const list = document.getElementById('duplicateReviewList');
  const help = document.getElementById('duplicateReviewHelp');
  const result = document.getElementById('duplicateReviewResult');
  const closeButton = document.getElementById('closeSelectedDuplicatesButton');
  const rescanButton = document.getElementById('rescanDuplicatesButton');
  const cancelButton = document.getElementById('cancelDuplicateReviewButton');
  const totalCloseCount = state.duplicateReview.groups.reduce((total, group) => total + group.closeCount, 0);
  const hasResult = Boolean(state.duplicateReview.resultMessage);

  section.classList.toggle('is-hidden', !state.duplicateReview.visible);
  // 同步 hidden 是为了让辅助技术和旧版浏览器都不会读到收起的确认区。
  section.hidden = !state.duplicateReview.visible;
  document.getElementById('duplicateReviewCount').textContent = hasResult ? '处理完成' : `${totalCloseCount} 个可关闭`;
  list.innerHTML = '';
  result.textContent = state.duplicateReview.resultMessage;
  result.classList.toggle('is-hidden', !hasResult);
  result.hidden = !hasResult;
  help.classList.toggle('is-hidden', hasResult);
  help.hidden = hasResult;
  renderDuplicateSelectionCount(closeButton);
  closeButton.classList.toggle('is-hidden', hasResult);
  closeButton.hidden = hasResult;
  rescanButton.classList.toggle('is-hidden', !hasResult);
  rescanButton.hidden = !hasResult;
  cancelButton.textContent = hasResult ? '关闭' : '取消';

  if (!state.duplicateReview.visible) {
    return;
  }

  if (hasResult) {
    return;
  }

  if (state.duplicateReview.groups.length === 0) {
    list.appendChild(createEmptyState('没有发现可关闭的重复标签'));
    return;
  }

  state.duplicateReview.groups.forEach((group) => {
    const checked = state.duplicateReview.selectedGroupKeys.has(group.duplicateKey);
    const item = document.createElement('label');
    item.className = 'duplicate-review-item';
    item.innerHTML = `
      <input type="checkbox" data-duplicate-key="${escapeHtml(group.duplicateKey)}" ${checked ? 'checked' : ''}>
      <span class="duplicate-review-main">
        <strong title="${escapeHtml(group.title)}">${escapeHtml(group.title)}</strong>
        <span>${escapeHtml(group.groupKey)} · ${escapeHtml(group.reason)} · 关闭 ${group.closeCount} 个</span>
        <span title="${escapeHtml(group.keepUrl)}">保留：${escapeHtml(group.keepTitle)}</span>
      </span>
    `;
    list.appendChild(item);
  });

  list.querySelectorAll('input[data-duplicate-key]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const duplicateKey = checkbox.dataset.duplicateKey;

      if (checkbox.checked) {
        state.duplicateReview.selectedGroupKeys.add(duplicateKey);
      } else {
        state.duplicateReview.selectedGroupKeys.delete(duplicateKey);
      }

      renderDuplicateSelectionCount(closeButton);
    });
  });
}

function renderDuplicateSelectionCount(closeButton) {
  const selectedCloseCount = state.duplicateReview.groups.reduce((total, group) => {
    return state.duplicateReview.selectedGroupKeys.has(group.duplicateKey) ? total + group.closeCount : total;
  }, 0);
  closeButton.textContent = selectedCloseCount > 0 ? `关闭已选 ${selectedCloseCount} 个` : '关闭已选重复标签';
}

function renderTabs({ scrollSelected = true } = {}) {
  const tabList = document.getElementById('searchResultList');
  const focusedElement = document.activeElement;
  const restoreResultFocus = Boolean(focusedElement && tabList.contains(focusedElement));
  const restoreCloseFocus = restoreResultFocus && Boolean(focusedElement.closest('.quick-result-close-button'));
  tabList.classList.toggle('is-searching', Boolean(state.query));
  const visibleTabs = getVisibleTabs();
  // 用户已选定页面后，异步补入其他窗口或关闭记录只能改变位置，不能更换目标。
  const preservedIndex = state.selectedResultKey === null
    ? -1
    : visibleTabs.findIndex((tab) => getSearchResultKey(tab) === state.selectedResultKey);
  let selectedIndex = -1;
  if (state.pendingClosedSelection === null || state.recentlyClosedTabsLoaded) {
    const previousIndex = state.pendingClosedSelection?.index ?? state.selectedIndex;
    selectedIndex = preservedIndex >= 0
      ? preservedIndex
      : clampSelectedIndexAfterClose(previousIndex, visibleTabs.length);
    state.pendingClosedSelection = null;
    if (state.selectedResultKey !== null) {
      state.selectedResultKey = getSearchResultKey(visibleTabs[selectedIndex]);
    }
  }
  state.visibleTabs = visibleTabs;
  state.selectedIndex = selectedIndex;
  document.getElementById('visibleCount').textContent = `${visibleTabs.length} 个结果`;
  document.getElementById('resultTitle').textContent = state.query ? '搜索结果' : '最近使用';
  renderSortHelp();
  tabList.innerHTML = '';

  if (visibleTabs.length === 0) {
    if (restoreResultFocus) {
      tabList.focus({ preventScroll: true });
    }
    if (state.query && state.recentlyClosedTabsLoading) {
      tabList.appendChild(createEmptyState('正在补充最近关闭记录', '已打开标签页没有匹配，稍后会继续更新结果。'));
      return;
    }

    tabList.appendChild(createEmptyState(
      state.query ? '没有匹配的标签页' : '当前没有可切换的标签页',
      state.query ? '可尝试标题或网址。' : ''
    ));
    return;
  }

  visibleTabs.forEach((tab, index) => {
    // 结果项外层改成 article，原因是右侧要预留独立操作槽，避免后续按钮语义挤在同一个根节点里。
    const item = document.createElement('article');
    item.className = `tab-item quick-result-item${index === selectedIndex ? ' is-selected' : ''}`;
    const isRecentlyClosed = tab.resultType === GROUPING.RECENTLY_CLOSED_RESULT_TYPE;
    item.dataset.action = isRecentlyClosed ? 'restore' : 'activate';
    item.dataset.tabId = String(tab.id);
    const groupLabel = getSearchResultGroupLabel(tab);
    const windowLabel = isCurrentPage(tab)
      ? '当前页'
      : tab.windowLabel || (tab.isCurrentWindow ? '当前窗口' : '其他窗口');
    const accessLabel = formatRecentAccessTime(normalizeSortTime(
      isRecentlyClosed ? tab.closedAt : tab.lastAccessedAt
    ));
    const metaText = accessLabel ? `${windowLabel} · ${accessLabel}` : windowLabel;
    const openButton = document.createElement('button');
    openButton.className = 'quick-result-open-button';
    openButton.type = 'button';

    if (isRecentlyClosed && tab.restoreScope === 'window') {
      openButton.title = '恢复整个最近关闭窗口';
    }
    openButton.innerHTML = `
      <span class="quick-result-main">
        <span class="tab-title" title="${escapeHtml(tab.title)}">${escapeHtml(tab.title)}</span>
        <span class="tab-url" title="${escapeHtml(tab.groupKey)} · ${escapeHtml(tab.url)}">${escapeHtml(groupLabel)} · ${escapeHtml(tab.url)}</span>
      </span>
      <span class="quick-result-meta">${escapeHtml(metaText)}</span>
    `;
    openButton.addEventListener('click', () => openSearchResult(tab));

    item.appendChild(openButton);

    if (canCloseSearchResultTab(tab)) {
      const closeButton = document.createElement('button');
      const displayName = getSearchResultDisplayName(tab);

      // 关闭按钮直接作为结果项的第二个网格子项，避免中间包裹层破坏打开和关闭按钮的兄弟关系。
      closeButton.className = 'quick-result-action-slot quick-result-close-button';
      closeButton.type = 'button';
      closeButton.textContent = '×';
      closeButton.title = '关闭标签';
      closeButton.setAttribute('aria-label', `关闭标签：${displayName}`);
      closeButton.addEventListener('click', (event) => closeSearchResultTab(tab, event));
      item.appendChild(closeButton);
    }
    tabList.appendChild(item);
  });

  if (scrollSelected) {
    keepSelectedResultVisible(tabList);
  }
  if (restoreResultFocus) {
    focusSelectedSearchResult(restoreCloseFocus);
  }
}

function keepSelectedResultVisible(tabList) {
  const selectedItem = tabList.querySelector('.quick-result-item.is-selected');

  if (selectedItem && typeof selectedItem.scrollIntoView === 'function') {
    // 键盘上下选择时列表本身不会自动滚动，这里只把高亮项滚进可视区域。
    selectedItem.scrollIntoView({ block: 'nearest' });
  }
}

function focusSelectedSearchResult(preferCloseButton = false) {
  const tabList = document.getElementById('searchResultList');
  if (!tabList) {
    return;
  }

  const selectedCloseButton = preferCloseButton
    ? tabList.querySelector('.quick-result-item.is-selected .quick-result-close-button')
    : null;
  const selectedOpenButton = selectedCloseButton
    || tabList.querySelector('.quick-result-item.is-selected .quick-result-open-button');

  if (selectedOpenButton && typeof selectedOpenButton.focus === 'function') {
    selectedOpenButton.focus({ preventScroll: true });
    return;
  }

  if (tabList && typeof tabList.focus === 'function') {
    tabList.focus({ preventScroll: true });
  }
}

function formatRecentAccessTime(timestamp, now = Date.now()) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return '';
  }

  const elapsedMs = Math.max(0, now - timestamp);
  // 这里用固定分钟换算，原因是最近使用只需要粗粒度提示，不需要精确到秒。
  const minuteMs = 60 * 1000;

  if (elapsedMs < minuteMs) {
    return '刚刚';
  }

  const minutes = Math.floor(elapsedMs / minuteMs);

  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} 小时前`;
  }

  return '更早';
}

function normalizeSearchText(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isAsciiToken(value) {
  return /^[a-z0-9]+$/.test(value);
}

function isSubsequenceMatch(source, query) {
  if (!isAsciiToken(query) || query.length < 3) {
    return false;
  }

  let queryIndex = 0;
  const compactSource = source.replace(/[^a-z0-9]/g, '');

  for (const char of compactSource) {
    if (char === query[queryIndex]) {
      queryIndex += 1;
    }

    if (queryIndex === query.length) {
      return true;
    }
  }

  return false;
}

function getSearchFieldParts(tab) {
  return {
    title: normalizeSearchText(tab.title),
    url: normalizeSearchText(tab.url)
  };
}

function getTokenMatchScore(parts, token) {
  if (!token) {
    return 0;
  }

  if (parts.title.includes(token)) {
    return 180;
  }
  if (parts.url.includes(token)) {
    return 80;
  }
  if (isSubsequenceMatch(parts.title, token)) {
    return 60;
  }
  return isSubsequenceMatch(parts.url, token) ? 40 : 0;
}

function getTokenizedSearchMatchScore(parts, tokens) {
  if (tokens.length === 0) {
    return 0;
  }

  let totalScore = 0;

  for (const token of tokens) {
    const tokenScore = getTokenMatchScore(parts, token);

    if (tokenScore <= 0) {
      return 0;
    }

    totalScore += tokenScore;
  }

  return tokens.length === 1
    ? totalScore
    : 100 + Math.round(totalScore / tokens.length);
}

function getSearchMatchScoreFromNormalizedQuery(tab, normalizedQuery, tokens) {
  if (!normalizedQuery) {
    return 0;
  }

  const parts = getSearchFieldParts(tab);
  if (parts.title === normalizedQuery) {
    return 400;
  }
  if (parts.title.includes(normalizedQuery)) {
    return 300;
  }

  const urlScore = parts.url.includes(normalizedQuery) ? 100 : 0;
  return Math.max(urlScore, getTokenizedSearchMatchScore(parts, tokens));
}

function getSearchMatchScore(tab, query) {
  const normalizedQuery = normalizeSearchText(query);
  return getSearchMatchScoreFromNormalizedQuery(
    tab,
    normalizedQuery,
    normalizedQuery.split(/\s+/).filter(Boolean)
  );
}

function normalizeSortTime(value) {
  const sortTime = Number(value);
  return Number.isFinite(sortTime) && sortTime > 0 ? sortTime : 0;
}

function getSearchSortTime(tab) {
  return normalizeSortTime(tab && tab.resultType === GROUPING.RECENTLY_CLOSED_RESULT_TYPE
    ? tab.closedAt
    : tab && tab.lastAccessedAt);
}

function compareRecentTabs(left, right) {
  const leftAccessedAt = normalizeSortTime(left.lastAccessedAt);
  const rightAccessedAt = normalizeSortTime(right.lastAccessedAt);

  if (leftAccessedAt !== rightAccessedAt) {
    return rightAccessedAt - leftAccessedAt;
  }

  if (left.isCurrentWindow !== right.isCurrentWindow) {
    return left.isCurrentWindow ? -1 : 1;
  }

  return (left.index || 0) - (right.index || 0);
}

function compareSearchTabs(leftRecord, rightRecord) {
  const left = leftRecord.tab;
  const right = rightRecord.tab;
  const leftScore = leftRecord.matchScore;
  const rightScore = rightRecord.matchScore;
  const leftType = left.resultType || 'open';
  const rightType = right.resultType || 'open';

  if (leftScore !== rightScore) {
    return rightScore - leftScore;
  }

  if (leftType !== rightType) {
    return leftType === 'open' ? -1 : 1;
  }

  if (leftType === 'open' && isCurrentPage(left) !== isCurrentPage(right)) {
    return isCurrentPage(left) ? 1 : -1;
  }

  if (leftRecord.sortTime !== rightRecord.sortTime) {
    return rightRecord.sortTime - leftRecord.sortTime;
  }

  if (Boolean(left.isCurrentWindow) !== Boolean(right.isCurrentWindow)) {
    return left.isCurrentWindow ? -1 : 1;
  }

  if ((left.index || 0) !== (right.index || 0)) {
    return (left.index || 0) - (right.index || 0);
  }

  return String(left.id || '').localeCompare(String(right.id || ''), 'zh-CN');
}

function limitVisibleResults(ranked, limit, selectedKey, getTab = (tab) => tab) {
  const visible = ranked.slice(0, limit).map(getTab);
  if (selectedKey && ranked.length > limit) {
    // 排名下降仍是同一页面，保留最后一个显示位置，避免回车切到顶替它的结果。
    const index = ranked.findIndex((item) => getSearchResultKey(getTab(item)) === selectedKey);
    if (index >= limit) {
      visible[limit - 1] = getTab(ranked[index]);
    }
  }
  return visible;
}

function getVisibleTabsFromState(sourceState) {
  const query = normalizeSearchText(sourceState.query);
  const tabs = Array.isArray(sourceState.tabs) ? sourceState.tabs : [];

  if (!query) {
    const recent = tabs
      .filter((tab) => {
        // 最近使用列表用于“切回别的页面”，当前窗口的当前标签继续展示会浪费首屏位置。
        return !isCurrentPage(tab);
      })
      .sort(compareRecentTabs);
    return limitVisibleResults(recent, DEFAULT_RECENT_RESULT_LIMIT, sourceState.selectedResultKey);
  }

  const recentlyClosedTabs = Array.isArray(sourceState.recentlyClosedTabs) ? sourceState.recentlyClosedTabs : [];
  const tokens = query.split(/\s+/).filter(Boolean);
  const openUrls = new Set(tabs.map((tab) => tab.url).filter(Boolean));
  const searchPool = [
    ...tabs.map((tab) => Object.assign({}, tab, { resultType: 'open' })),
    ...recentlyClosedTabs.filter((tab) => !openUrls.has(tab.url))
  ];

  const matches = searchPool
    .map((tab) => {
      const matchScore = getSearchMatchScoreFromNormalizedQuery(tab, query, tokens);

      return {
        tab,
        matchScore,
        sortTime: getSearchSortTime(tab)
      };
    })
    .filter((record) => record.matchScore > 0)
    .sort(compareSearchTabs);
  return limitVisibleResults(matches, SEARCH_RESULT_LIMIT, sourceState.selectedResultKey, (record) => record.tab);
}

function clampSelectedIndex(index, total) {
  if (total <= 0) {
    return -1;
  }

  if (index < 0) {
    return total - 1;
  }

  if (index >= total) {
    return 0;
  }

  return index;
}

function clampSelectedIndexAfterClose(index, total) {
  if (total <= 0) {
    return -1;
  }

  if (index < 0) {
    return 0;
  }

  if (index >= total) {
    // 关闭列表末尾结果后应落到新的末尾，而不是复用键盘循环选择跳回第一项。
    return total - 1;
  }

  return index;
}

function getVisibleTabs() {
  return getVisibleTabsFromState(state);
}

function createEmptyState(text, hint = '') {
  const element = document.createElement('div');
  element.className = 'empty-state';
  const title = document.createElement('strong');
  title.textContent = text;
  element.appendChild(title);

  if (hint) {
    const detail = document.createElement('span');
    detail.textContent = hint;
    element.appendChild(detail);
  }

  return element;
}

function setBusy(isBusy) {
  state.busy = Boolean(isBusy);
  document.querySelectorAll('button').forEach((button) => {
    // 部分按钮因为排序边界或唯一条件而永久禁用，忙碌态结束后不能把这些按钮误恢复。
    button.disabled = isBusy || button.dataset.staticDisabled === 'true';
  });
}

function setStatus(text) {
  document.getElementById('statusText').textContent = text;
}

function setActionStatus(text, options = {}) {
  const status = document.getElementById('actionStatusText');

  if (!status) {
    return;
  }

  status.textContent = text || '';
  status.classList.toggle('is-success', Boolean(options.success && text));
  status.classList.toggle('is-error', Boolean(options.error && text));
}

function setMainActionLabel(text) {
  const label = document.querySelector('#organizeButton .main-action-label');

  if (label) {
    label.textContent = text;
  }
}

function resetMainActionLabelLater() {
  if (state.actionStatusResetTimer) {
    window.clearTimeout(state.actionStatusResetTimer);
  }

  state.actionStatusResetTimer = window.setTimeout(() => {
    setMainActionLabel('整理当前窗口');
    state.actionStatusResetTimer = null;
  }, 1800);
}

function setRuleFormStatus(text, options = {}) {
  const status = document.getElementById('groupRuleFormStatus');

  if (status) {
    status.textContent = text;
    status.classList.toggle('is-error', Boolean(options.error && text));
  }
}

function formatActionResult(action, result) {
  if (action === UNDO_ORGANIZE_ACTION) {
    return result.message;
  }
  if (action === ORGANIZE_TABS_ACTION) {
    const changes = [];
    if (result.movedCount > 0) {
      changes.push(`移动 ${result.movedCount} 个标签`);
    }
    if (result.groupCount > 0) {
      changes.push(`创建 ${result.groupCount} 个分组`);
    }
    if (result.updatedGroupCount > 0) {
      changes.push(`更新 ${result.updatedGroupCount} 个分组`);
    }
    if (result.ungroupedTabCount > 0) {
      changes.push(`取消 ${result.ungroupedTabCount} 个标签的分组`);
    }

    const failures = [];
    if (result.undoWarning) {
      failures.push(result.undoWarning);
    }
    if (result.failedMoveCount > 0) {
      failures.push(`${result.failedMoveCount} 个标签未能移动`);
    }
    if (result.failedGroupCount > 0) {
      failures.push(`${result.failedGroupCount} 处分组调整失败`);
    }
    if (changes.length === 0 && failures.length === 0) {
      return '已是目标顺序与分组，无需调整';
    }

    return [
      ...changes,
      ...(result.unchangedCount > 0 ? [`${result.unchangedCount} 个标签无需移动`] : []),
      ...failures
    ].join('，');
  }

  if (action === 'toggle-priority-group') {
    return result.starred ? `已将 ${result.groupKey} 设为优先分组` : `已取消 ${result.groupKey} 的优先分组`;
  }

  if (action === 'move-priority-group') {
    return result.moved ? '已调整优先分组顺序' : '优先分组顺序未变化';
  }

  if (action === 'activate-tab') {
    return '已切换到目标标签';
  }

  if (action === 'restore-closed-session') {
    return '已恢复最近关闭标签页';
  }

  if (action === 'create-group-rule' || action === 'update-group-rule') {
    return `已保存分组规则：${result.rule.name}`;
  }

  if (action === 'delete-group-rule') {
    return '已删除分组规则';
  }

  if (action === 'move-group-rule') {
    return result.moved ? '已调整分组规则顺序' : '分组规则顺序未变化';
  }

  return '操作已完成';
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
