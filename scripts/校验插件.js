const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const rootDir = path.resolve(__dirname, '..');
const requiredFiles = [
  'manifest.json',
  'grouping.js',
  'organize-undo.js',
  'background.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'README.md',
  'assets/logo.png',
  'assets/icons/icon-source.png',
  'assets/icons/icon-16.png',
  'assets/icons/icon-32.png',
  'assets/icons/icon-48.png',
  'assets/icons/icon-128.png'
];

for (const file of requiredFiles) {
  const filePath = path.join(rootDir, file);

  if (!fs.existsSync(filePath)) {
    throw new Error(`缺少必要文件：${file}`);
  }
}

const manifestPath = path.join(rootDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

if (manifest.manifest_version !== 3) {
  throw new Error('manifest.json 必须使用 Manifest V3');
}

assert.match(manifest.version, /^\d+\.\d+\.\d+$/);

if (!manifest.permissions.includes('tabs')
  || !manifest.permissions.includes('tabGroups')
  || !manifest.permissions.includes('storage')
  || !manifest.permissions.includes('sessions')) {
  throw new Error('manifest.json 缺少必要权限');
}

if (!manifest.icons || !manifest.action || !manifest.action.default_icon) {
  throw new Error('manifest.json 必须声明插件图标');
}

assert.ok(manifest.description.includes('一键整理'));
assert.ok(manifest.description.includes('搜索'));

const popupHtmlPath = path.join(rootDir, 'popup.html');
const popupStructureHtmlContent = fs.readFileSync(popupHtmlPath, 'utf8');
const popupCssPath = path.join(rootDir, 'popup.css');
const popupStructureCssContent = fs.readFileSync(popupCssPath, 'utf8');
const popupJsPath = path.join(rootDir, 'popup.js');
const popupStructureJsContent = fs.readFileSync(popupJsPath, 'utf8');
const groupingJsPath = path.join(rootDir, 'grouping.js');
const groupingStructureJsContent = fs.readFileSync(groupingJsPath, 'utf8');
const backgroundStructureJsContent = fs.readFileSync(path.join(rootDir, 'background.js'), 'utf8');
const releaseWorkflowContent = fs.readFileSync(path.join(rootDir, '.github', 'workflows', '发布.yml'), 'utf8');
const readmePath = path.join(rootDir, 'README.md');
const readmeStructureContent = fs.readFileSync(readmePath, 'utf8');

assert.ok(popupStructureHtmlContent.includes('class="primary-action main-organize-action"'));
assert.ok(popupStructureHtmlContent.includes('class="secondary-action-grid"'));
assert.ok(popupStructureHtmlContent.includes('<h1>标签之神</h1>'));
assert.ok(!popupStructureHtmlContent.includes('id="summaryText"'));
assert.ok(popupStructureHtmlContent.includes('搜索标签页'));
assert.ok(popupStructureHtmlContent.includes('id="searchResultList"'));
assert.ok(popupStructureHtmlContent.includes('id="searchResultList" class="tab-list quick-result-list" tabindex="-1"'));
assert.ok(popupStructureHtmlContent.includes('id="sortHelpButton"'));
assert.ok(popupStructureHtmlContent.includes('id="sortHelpText"'));
assert.ok(popupStructureHtmlContent.includes('aria-label="高级管理"'));
assert.ok(popupStructureHtmlContent.includes('>高级管理</button>'));
assert.ok(!popupStructureHtmlContent.includes('<h2>管理操作</h2>'));
assert.ok(popupStructureHtmlContent.includes('class="management-overview"'));
assert.ok(popupStructureHtmlContent.includes('id="managementAppearanceSummary"'));
assert.ok(popupStructureHtmlContent.includes('id="managementAppearancePanel"'));
assert.ok(popupStructureHtmlContent.includes('id="colorSchemeStatus"'));
assert.strictEqual((popupStructureHtmlContent.match(/name="colorScheme"/g) || []).length, 4);
assert.ok(popupStructureHtmlContent.includes('id="managementShortcutsSummary"'));
assert.ok(popupStructureHtmlContent.includes('id="managementRulesSummary"'));
assert.ok(popupStructureHtmlContent.includes('id="managementPrioritySummary"'));
assert.ok(popupStructureHtmlContent.includes('id="managementRulesPanel"'));
assert.ok(popupStructureHtmlContent.includes('id="managementPriorityPanel"'));
assert.ok(popupStructureHtmlContent.includes('id="managementShortcutsPanel"'));
assert.ok(popupStructureHtmlContent.includes('id="openShortcutSettingsButton"'));
assert.ok(!popupStructureHtmlContent.includes('performanceDiagnostics'));
assert.strictEqual((popupStructureHtmlContent.match(/data-management-panel-button="/g) || []).length, 4);
assert.strictEqual((popupStructureHtmlContent.match(/data-management-panel="/g) || []).length, 4);
assert.strictEqual((popupStructureHtmlContent.match(/id="scanDuplicatesButton"/g) || []).length, 1);
// 搜索会隐藏常用操作区，重复确认面板须在它的外面。
assert.match(popupStructureHtmlContent, /<\/section>\s*<section id="duplicateReviewSection"/);
assert.ok(popupStructureHtmlContent.indexOf('id="duplicateReviewSection"') > popupStructureHtmlContent.indexOf('class="quick-action-area"'));
assert.ok(popupStructureHtmlContent.indexOf('id="duplicateReviewSection"') < popupStructureHtmlContent.indexOf('id="moreToolsSection"'));
assert.ok(popupStructureHtmlContent.includes('id="duplicateReviewHelp"'));
assert.ok(popupStructureHtmlContent.includes('id="duplicateReviewResult"'));
assert.ok(popupStructureHtmlContent.includes('id="rescanDuplicatesButton"'));
assert.ok(popupStructureHtmlContent.includes('tabindex="-1"'));
assert.ok(popupStructureCssContent.includes('.main-organize-action'));
assert.ok(popupStructureCssContent.includes('.secondary-action-grid'));
assert.ok(popupStructureCssContent.includes('.management-summary-button'));
assert.ok(popupStructureCssContent.includes('.management-panel'));
assert.ok(!popupStructureCssContent.includes('performance-diagnostics'));
assert.ok(popupStructureCssContent.includes('.quick-result-item'));
assert.ok(popupStructureCssContent.includes('--primary: #0f766e;'));
assert.ok(popupStructureCssContent.includes(':root[data-color-scheme="navy"]'));
assert.ok(popupStructureCssContent.includes(':root[data-color-scheme="violet"]'));
assert.ok(popupStructureCssContent.includes(':root[data-color-scheme="indigo"]'));
assert.ok(popupStructureCssContent.includes('--primary-ring: var(--primary);'));
assert.match(popupStructureCssContent, /button:active\s*{[^}]*background: var\(--primary-line\);/s);
assert.match(popupStructureCssContent, /\.primary-action:active\s*{[^}]*background: var\(--primary-strong\);/s);
assert.match(popupStructureCssContent, /\.danger-button:active\s*{[^}]*background: #ffeceb;/s);
assert.ok(popupStructureCssContent.includes('.color-scheme-option:has(input:checked)'));
assert.match(popupStructureCssContent, /\.popup-shell\s*\{[^}]*border-top: 3px solid var\(--primary\);/s);
assert.match(popupStructureCssContent, /\.quick-result-list\s*\{[^}]*max-height: 190px;/s);
assert.match(popupStructureCssContent, /\.quick-result-list\.is-searching\s*\{[^}]*max-height: 360px;/s);
assert.ok(popupStructureCssContent.includes('.popup-shell:has(.quick-result-list.is-searching) .quick-action-area'));
assert.ok(popupStructureCssContent.includes('.popup-shell:has(.quick-result-list.is-searching) .more-tools-section'));
assert.ok(popupStructureJsContent.includes('quick-result-open-button'));
assert.ok(popupStructureJsContent.includes('quick-result-action-slot'));
assert.ok(popupStructureJsContent.includes("document.createElement('article')"));
assert.ok(!popupStructureJsContent.includes("const item = document.createElement('button');\n    item.className = `tab-item quick-result-item"));
assert.ok(popupStructureCssContent.includes('.quick-result-open-button'));
assert.ok(popupStructureCssContent.includes('.quick-result-action-slot'));
assert.ok(popupStructureCssContent.includes('grid-template-columns: minmax(0, 1fr) 40px;'));
assert.ok(!popupStructureCssContent.includes('.stats-grid'));
assert.ok(!popupStructureCssContent.includes('.stat-item'));
assert.ok(!popupStructureCssContent.includes('.icon-help-button'));
assert.ok(!popupStructureCssContent.includes('.management-section-label'));
assert.ok(popupStructureJsContent.includes('function canCloseSearchResultTab'));
assert.ok(popupStructureJsContent.includes('function getSearchResultDisplayName'));
assert.ok(popupStructureJsContent.includes('function getSearchResultGroupLabel'));
assert.ok(popupStructureJsContent.includes('async function closeSearchResultTab'));
assert.ok(popupStructureJsContent.includes('function focusSelectedSearchResult'));
assert.ok(popupStructureJsContent.includes('function getSearchResultIndexFromElement'));
assert.ok(popupStructureJsContent.includes('function syncSelectedIndexFromSearchResultFocus'));
assert.ok(popupStructureJsContent.includes('function syncSelectedIndexFromSearchResultElement'));
assert.ok(popupStructureJsContent.includes('function clampSelectedIndexAfterClose'));
assert.ok(popupStructureJsContent.includes("closest('.quick-result-item')"));
assert.ok(popupStructureJsContent.includes('state.selectedIndex = clampSelectedIndexAfterClose(state.selectedIndex, remainingVisibleCount);'));
assert.ok(popupStructureJsContent.includes('return total - 1;'));
assert.ok(popupStructureJsContent.includes('function handleSearchResultNavigationKeydown'));
assert.ok(popupStructureJsContent.includes('function handleSearchResultListKeydown'));
assert.ok(popupStructureJsContent.includes("document.getElementById('searchResultList').addEventListener('keydown', handleSearchResultListKeydown)"));
assert.ok(!popupStructureJsContent.includes("openButton.addEventListener('keydown', handleSearchResultListKeydown)"));
assert.ok(popupStructureJsContent.includes('handleSearchResultNavigationKeydown(event)'));
assert.ok(popupStructureJsContent.includes('function selectSearchResult'));
assert.ok(popupStructureJsContent.includes('handleSearchResultNavigationKeydown(event, { focusSelectedResult: true })'));
assert.ok(popupStructureJsContent.includes('focusSelectedSearchResult();'));
assert.ok(popupStructureJsContent.includes("if (event.key === 'Enter')"));
assert.ok(popupStructureJsContent.includes("syncSelectedIndexFromSearchResultElement(closeButton);"));
assert.ok(popupStructureJsContent.includes('syncSelectedIndexFromSearchResultElement(event && (event.currentTarget || event.target));'));
assert.ok(popupStructureJsContent.includes("sendMessage('close-search-result-tab'"));
assert.ok(popupStructureJsContent.includes('function isCurrentPage(tab)'));
assert.ok(popupStructureJsContent.includes('audible: Boolean(sourceTab.audible)'));
assert.ok(backgroundStructureJsContent.includes("importScripts('grouping.js')"));
assert.ok(popupStructureHtmlContent.indexOf('src="grouping.js"') < popupStructureHtmlContent.indexOf('src="popup.js"'));
assert.ok(releaseWorkflowContent.includes('grouping.js'));
assert.ok(releaseWorkflowContent.includes('organize-undo.js'));
assert.ok(releaseWorkflowContent.includes('assets/icons/icon-128.png'));
assert.ok(!releaseWorkflowContent.includes('            README.md \\'));
assert.ok(!releaseWorkflowContent.includes('            assets\n'));
assert.ok(groupingStructureJsContent.includes('function buildResolvedGroupTitleMapFromGroupInfos'));
const batchSnapshotFunctionStart = groupingStructureJsContent.indexOf('function buildTabSnapshotsFromNormalizedSettings');
const batchSnapshotFunctionEnd = groupingStructureJsContent.indexOf('\n  // 显式命名空间', batchSnapshotFunctionStart);
const batchSnapshotFunctionSource = groupingStructureJsContent.slice(
  batchSnapshotFunctionStart,
  batchSnapshotFunctionEnd
);
assert.ok(batchSnapshotFunctionSource.includes('buildResolvedGroupTitleMapFromGroupInfos'));
assert.ok(!batchSnapshotFunctionSource.includes('buildResolvedGroupTitleMapFromNormalizedSettings'));
assert.ok(!backgroundStructureJsContent.includes("if (action === 'get-search-state')"));
assert.ok(!popupStructureJsContent.includes("sendMessage('get-search-state')"));
assert.ok(!backgroundStructureJsContent.includes('function queryAllWindowTabs'));
assert.ok(!backgroundStructureJsContent.includes('function regroupRestoredTabs'));
assert.ok(!backgroundStructureJsContent.includes('function getRevalidatedDuplicateTab'));
assert.ok(!groupingStructureJsContent.includes('organizeWithGroups'));
assert.ok(!groupingStructureJsContent.includes('duplicateKeepStrategy'));
assert.ok(!groupingStructureJsContent.includes('function buildTabSnapshots(tabs'));
assert.ok(!backgroundStructureJsContent.includes('function buildOrganizedTabs(tabs'));
assert.ok(!backgroundStructureJsContent.includes('tabgod.recentAccess'));
assert.ok(popupStructureJsContent.includes('event.stopPropagation()'));
assert.ok(popupStructureJsContent.includes('quick-result-close-button'));
assert.ok(popupStructureJsContent.includes('item.appendChild(openButton)'));
assert.ok(popupStructureJsContent.includes('item.appendChild(closeButton)'));
assert.ok(!popupStructureJsContent.includes('actionSlot.appendChild(closeButton)'));
assert.ok(popupStructureCssContent.includes('.quick-result-close-button'));
assert.ok(popupStructureCssContent.includes('.quick-result-close-button:focus-visible'));
assert.match(popupStructureCssContent, /\.quick-result-close-button\s*\{[^}]*opacity: 0\.78;/s);
assert.match(popupStructureCssContent, /\.quick-result-item\.is-selected \.quick-result-close-button[^}]*\{[^}]*opacity: 1;/s);
assert.ok(popupStructureJsContent.includes('activeManagementPanel'));
assert.ok(popupStructureJsContent.includes('renderManagementOverview'));
assert.ok(popupStructureJsContent.includes('chrome.commands.getAll()'));
assert.ok(popupStructureJsContent.includes("document.addEventListener('keydown', handlePopupShortcutKeydown)"));
assert.ok(popupStructureJsContent.includes("chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })"));
assert.ok(popupStructureJsContent.includes('chrome.sessions.onChanged.addListener'));
assert.ok(backgroundStructureJsContent.includes("showCommandBadge('✓'"));
// 首屏常用操作必须避免空状态文本占位，否则整理按钮和辅助操作之间会出现无意义留白。
assert.ok(popupStructureCssContent.includes('.action-status-text:empty'));
assert.ok(popupStructureCssContent.includes('.status-text:empty'));
assert.ok(!popupStructureJsContent.includes("setStatus('已加载标签页')"));
// 弹窗主体不能拉伸自动网格行，否则可用高度增加时会把各模块之间的间距放大。
assert.match(popupStructureCssContent, /\.popup-shell\s*\{[^}]*align-content: start;[^}]*min-height: auto;/s);
// 标题区是弹窗入口信息，不应该用大卡片高度挤占高频操作的可见空间。
assert.match(popupStructureCssContent, /\.popup-header\s*\{\s*align-items: flex-start;\s*padding: 2px 2px 0;[^}]*border: 0;[^}]*box-shadow: none;/s);
// 弹窗滚动容器很短，按钮和列表项不应使用位移或阴影过渡，否则滚动和点击会显得卡顿。
assert.ok(!popupStructureCssContent.includes('transform 160ms'));
assert.ok(!popupStructureCssContent.includes('box-shadow 160ms'));
assert.ok(!popupStructureCssContent.includes('transform: translateY(1px)'));
assert.ok(!popupStructureCssContent.includes('box-shadow: 0 1px 0 rgba(15, 23, 42, 0.03)'));
assert.ok(popupStructureCssContent.includes('.duplicate-review-panel'));
assert.ok(popupStructureCssContent.includes('scroll-margin-top: 10px;'));
assert.ok(readmeStructureContent.includes('“高级管理”里新增自定义分组规则'));
assert.ok(readmeStructureContent.includes('搜索框会自动聚焦'));
assert.ok(readmeStructureContent.includes('最近关闭的标签页'));
assert.ok(readmeStructureContent.includes('`sessions`'));
assert.ok(readmeStructureContent.includes('搜索结果里的普通标签页可以直接关闭'));
assert.ok(readmeStructureContent.includes('固定标签、当前正在看的标签和正在播放声音的标签不会显示关闭入口'));
assert.ok(readmeStructureContent.includes('实际生效的打开和整理快捷键'));
assert.ok(readmeStructureContent.includes('`chrome.storage.local`'));
assert.ok(!readmeStructureContent.includes('“更多工具”里新增自定义分组规则'));

for (const scriptFile of ['grouping.js', 'organize-undo.js', 'background.js', 'popup.js']) {
  const scriptPath = path.join(rootDir, scriptFile);
  const scriptContent = fs.readFileSync(scriptPath, 'utf8');

  // 使用 vm.Script 只做语法解析，不执行浏览器专属 API，避免在 Node 环境误触发逻辑。
  new vm.Script(scriptContent, { filename: scriptFile });
}

const backgroundPath = path.join(rootDir, 'background.js');
const backgroundContent = fs.readFileSync(backgroundPath, 'utf8');
const undoContent = fs.readFileSync(path.join(rootDir, 'organize-undo.js'), 'utf8');
const groupingContent = fs.readFileSync(groupingJsPath, 'utf8');

function makeSessionStorage() {
  const values = {};
  return {
    onChanged: { addListener() {} },
    async get(key) { return { [key]: structuredClone(values[key]) }; },
    async set(items) { Object.assign(values, structuredClone(items)); },
    async remove(key) { delete values[key]; }
  };
}

function loadBackground(sandbox) {
  sandbox.chrome.windows ??= {};
  sandbox.chrome.windows.onRemoved = { addListener() {} };
  sandbox.crypto = require('node:crypto').webcrypto;
  vm.runInContext(undoContent, sandbox, { filename: 'organize-undo.js' });
  vm.runInContext(backgroundContent, sandbox, { filename: 'background.js' });
}
const backgroundCommandListeners = [];
const backgroundBadgeCalls = [];
const backgroundTimers = new Map();
let backgroundTimerId = 0;
const backgroundSandbox = {
  URL,
  setTimeout(callback, delay) {
    backgroundTimerId += 1;
    backgroundTimers.set(backgroundTimerId, { callback, delay });
    return backgroundTimerId;
  },
  clearTimeout(timerId) {
    backgroundTimers.delete(timerId);
  },
  chrome: {
    runtime: {
      onMessage: {
        addListener() {}
      }
    },
    commands: {
      onCommand: {
        addListener(listener) {
          backgroundCommandListeners.push(listener);
        }
      }
    },
    action: {
      async setBadgeText(options) {
        backgroundBadgeCalls.push({ type: 'text', options });
      },
      async setBadgeBackgroundColor(options) {
        backgroundBadgeCalls.push({ type: 'color', options });
      }
    },
    tabs: {}
  }
};

vm.createContext(backgroundSandbox);
vm.runInContext(groupingContent, backgroundSandbox, { filename: 'grouping.js' });
const ruleMatchContextCacheParseCount = vm.runInContext(`(() => {
  let parseCount = 0;
  const NativeUrl = URL;
  URL = class CountingUrl extends NativeUrl { constructor(...args) { super(...args); parseCount += 1; } };
  const tabs = Array.from({ length: 60 }, (_, index) => ({
    url: 'https://site-' + index + '.example.com/page',
    pinned: false
  }));
  const conditionTree = {
    type: 'group',
    logic: 'and',
    children: [{ type: 'condition', field: 'hostname', operator: 'contains', value: 'never-match.invalid' }]
  };
  const settings = TabGodGrouping.normalizeSettings({
    groupRules: [{
      id: 'cache-miss',
      name: '缓存未命中规则',
      enabled: true,
      targetGroupKey: 'custom:缓存',
      targetTitle: '缓存',
      minTabsPerGroup: 1,
      conditionTree
    }]
  });
  tabs.forEach((tab) => TabGodGrouping.getResolvedGroupInfoFromNormalizedSettings(tab, settings));
  tabs.forEach((tab) => TabGodGrouping.doesRuleMatchTab(settings.groupRules[0], tab));
  URL = NativeUrl;
  return parseCount;
})()`, backgroundSandbox);
assert.strictEqual(ruleMatchContextCacheParseCount, 60);
const backgroundGroupingApi = backgroundSandbox.TabGodGrouping;
let backgroundNormalizeSettingsCallCount = 0;
let backgroundResolvedGroupInfoCallCount = 0;
let backgroundHostnameKeyCalls = new Map();
// 为验证批量性能，只包装后台实际导入的共享入口，不改变测试直接调用的原始接口和业务结果。
backgroundSandbox.TabGodGrouping = Object.freeze(Object.assign({}, backgroundGroupingApi, {
  normalizeSettings(settings) {
    backgroundNormalizeSettingsCallCount += 1;
    return backgroundGroupingApi.normalizeSettings(settings);
  },
  getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings) {
    backgroundResolvedGroupInfoCallCount += 1;
    return backgroundGroupingApi.getResolvedGroupInfoFromNormalizedSettings(tab, normalizedSettings);
  },
  getHostnameKey(url) {
    backgroundHostnameKeyCalls.set(url, (backgroundHostnameKeyCalls.get(url) || 0) + 1);
    return backgroundGroupingApi.getHostnameKey(url);
  }
}));
// 校验脚本继续通过沙箱属性访问纯函数，避免测试依赖后台脚本内部的词法声明方式。
Object.assign(backgroundSandbox, backgroundGroupingApi);
loadBackground(backgroundSandbox);

// 原始配置包装只服务校验用例，生产批量路径直接接收已归一化配置。
Object.assign(backgroundSandbox, {
  getResolvedGroupInfo(tab, settings) {
    return backgroundSandbox.TabGodGrouping.getResolvedGroupInfoFromNormalizedSettings(
      tab,
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings)
    );
  },
  buildTabSnapshots(tabs, settings) {
    return backgroundSandbox.TabGodGrouping.buildTabSnapshotsFromNormalizedSettings(
      tabs,
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings)
    );
  },
  buildOrganizedTabs(tabs, settings) {
    return backgroundSandbox.buildOrganizedTabsFromNormalizedSettings(
      tabs,
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings)
    );
  },
  buildRecentlyClosedTabSnapshots(sessions, settings, selectedResult) {
    return backgroundSandbox.buildRecentlyClosedTabSnapshotsFromNormalizedSettings(
      sessions,
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings),
      selectedResult
    );
  },
  buildGroupSummaries(tabs, settings) {
    return backgroundSandbox.buildGroupSummariesFromNormalizedSettings(
      tabs,
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings)
    );
  },
  async reconcileCurrentWindowGroups(settings) {
    return backgroundSandbox.reconcileWindowGroupsFromTabs(
      (await backgroundSandbox.queryCurrentWindowTabs()).map((tab) => ({ windowId: 1, ...tab })),
      backgroundSandbox.TabGodGrouping.normalizeSettings(settings)
    );
  }
});

function makeConditionTree(children, logic = 'and') {
  return {
    type: 'group',
    logic,
    children: children.map((condition) => Object.assign({ type: 'condition' }, condition))
  };
}

// 主域名归并是核心分组契约，校验脚本覆盖它可以避免后续改动退回完整域名分组。
assert.strictEqual(backgroundSandbox.getDomainKey('https://mail.google.com/inbox'), 'google.com');
assert.strictEqual(backgroundSandbox.getDomainKey('https://docs.google.com/document'), 'google.com');
assert.strictEqual(backgroundSandbox.getDomainKey('https://a.example.com.cn/path'), 'example.com.cn');
assert.strictEqual(backgroundSandbox.getDomainKey('http://localhost:3000'), 'localhost');
assert.strictEqual(backgroundSandbox.getDomainKey('http://127.0.0.1:8080'), '127.0.0.1');
assert.strictEqual(backgroundSandbox.getDomainKey('不是有效网址'), '其他');
assert.strictEqual(backgroundSandbox.getHostnameKey('https://mail.google.com/inbox'), 'mail.google.com');
assert.strictEqual(backgroundSandbox.getHostnameKey('不是有效网址'), '其他');

const recentlyClosedSnapshots = backgroundSandbox.buildRecentlyClosedTabSnapshots([
  {
    lastModified: 1710000000,
    tab: {
      sessionId: 'closed-tab-1',
      title: '关闭页面',
      url: 'https://docs.example.com/page'
    }
  }
], {});

assert.strictEqual(recentlyClosedSnapshots.length, 1);
assert.strictEqual(recentlyClosedSnapshots[0].resultType, 'recentlyClosed');
assert.strictEqual(recentlyClosedSnapshots[0].sessionId, 'closed-tab-1');
assert.strictEqual(recentlyClosedSnapshots[0].groupKey, 'example.com');
assert.strictEqual(recentlyClosedSnapshots[0].groupTitle, 'example');
assert.strictEqual(recentlyClosedSnapshots[0].restoreScope, 'tab');
assert.strictEqual(recentlyClosedSnapshots[0].closedAt, 1710000000000);

const recentlyClosedWindowSnapshots = backgroundSandbox.buildRecentlyClosedTabSnapshots([
  {
    lastModified: 1710000000,
    window: {
      sessionId: 'closed-window-1',
      tabs: [
        {
          title: '窗口里的关闭页面',
          url: 'https://mail.example.com/inbox'
        }
      ]
    }
  }
], {});

assert.strictEqual(recentlyClosedWindowSnapshots.length, 1);
assert.strictEqual(recentlyClosedWindowSnapshots[0].sessionId, 'closed-window-1');
assert.strictEqual(recentlyClosedWindowSnapshots[0].groupKey, 'example.com');
assert.strictEqual(recentlyClosedWindowSnapshots[0].restoreScope, 'window');
assert.strictEqual(recentlyClosedWindowSnapshots[0].closedAt, 1710000000000);
assert.ok(recentlyClosedWindowSnapshots[0].windowLabel.includes('1 个标签'));

const closedSessionFixtures = [
  { tab: { sessionId: 'single', url: 'https://closed.test/single' } },
  { window: { sessionId: 'window', tabs: [
    { url: 'https://closed.test/same' }, { url: 'https://closed.test/same' }
  ] } }
];
const closedIds = (sessions) => Array.from(backgroundSandbox.buildRecentlyClosedTabSnapshots(sessions, {}), (tab) => tab.id);
const originalClosedIds = closedIds(closedSessionFixtures);
assert.strictEqual(new Set(originalClosedIds).size, 3);
assert.deepStrictEqual(closedIds([{ tab: { sessionId: 'new' } }, ...closedSessionFixtures]).slice(1), originalClosedIds);
const fullHistory = [
  { window: { sessionId: 'large', tabs: Array.from({ length: 103 }, (_, i) => ({ title: String(i) })) } },
  { tab: { sessionId: 'older', title: '仍可恢复的单页' } }
];
const limitedHistory = backgroundSandbox.buildRecentlyClosedTabSnapshots(fullHistory, {});
assert.strictEqual(limitedHistory.length, 100);
assert.strictEqual(limitedHistory.at(-1).id, 'closed-window-large-99');
for (const selected of [{ id: 'closed-tab-older' }, { id: 'closed-window-large-102', windowTabIndex: 102 }]) {
  const history = backgroundSandbox.buildRecentlyClosedTabSnapshots(fullHistory, {}, selected);
  assert.strictEqual(history.length, 100);
  assert.strictEqual(history.at(-1).id, selected.id);
  assert.strictEqual(history.at(-1).windowTabIndex, selected.windowTabIndex);
}
assert.deepStrictEqual(
  backgroundSandbox.buildRecentlyClosedTabSnapshots(fullHistory, {}, { id: 'closed-tab-expired' }),
  limitedHistory
);

assert.strictEqual(backgroundSandbox.normalizeSettings({}).minTabsPerGroup, 2);
assert.strictEqual(backgroundSandbox.normalizeSettings({ minTabsPerGroup: 3 }).minTabsPerGroup, 3);
assert.strictEqual(backgroundSandbox.normalizeSettings({ minTabsPerGroup: 0 }).minTabsPerGroup, 2);
assert.strictEqual(backgroundSandbox.normalizeSettings({ minTabsPerGroup: 1 }).minTabsPerGroup, 1);
assert.strictEqual(backgroundSandbox.normalizeSettings({ minTabsPerGroup: 2.5 }).minTabsPerGroup, 2);
assert.strictEqual(backgroundSandbox.normalizeSettings({ minTabsPerGroup: '3' }).minTabsPerGroup, 2);
assert.strictEqual(typeof backgroundSandbox.getResolvedGroupInfoFromNormalizedSettings, 'function');

const normalizedRuleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  groupRules: [
    {
      id: 'rule-old',
      name: '  项目 A  ',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '  项目 A  ',
      minTabsPerGroup: 1,
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'contains', value: 'github.com' }
      ]),
      createdAt: 10,
      updatedAt: 20
    },
    {
      id: '',
      name: '',
      targetTitle: '',
      conditionTree: makeConditionTree([])
    }
  ]
});

assert.strictEqual(normalizedRuleSettings.groupRules.length, 1);
assert.strictEqual(normalizedRuleSettings.groupRules[0].name, '项目 A');
assert.strictEqual(normalizedRuleSettings.groupRules[0].targetTitle, '项目 A');
assert.strictEqual(normalizedRuleSettings.groupRules[0].minTabsPerGroup, 1);
assert.strictEqual(normalizedRuleSettings.groupRules[0].conditionTree.children[0].value, 'github.com');
assert.strictEqual(normalizedRuleSettings.groupRules[0].conditions, undefined);
assert.strictEqual(normalizedRuleSettings.groupRules[0].createdAt, undefined);
assert.strictEqual(normalizedRuleSettings.groupRules[0].updatedAt, undefined);

const normalizedTreeRuleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 2,
  groupRules: [
    {
      id: 'rule-project-a',
      name: '项目 A',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: null,
      conditionTree: {
        type: 'group',
        logic: 'and',
        children: [
          {
            type: 'group',
            logic: 'or',
            children: [
              { type: 'condition', field: 'hostname', operator: 'contains', value: 'github.com' },
              { type: 'condition', field: 'hostname', operator: 'contains', value: 'docs.example.com' }
            ]
          },
          { type: 'condition', field: 'path', operator: 'contains', value: 'project-a' }
        ]
      },
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-old-conditions',
      name: '旧规则不兼容',
      enabled: true,
      targetGroupKey: 'custom:旧规则',
      targetTitle: '旧规则',
      conditions: [{ field: 'hostname', operator: 'contains', value: 'legacy.example.com' }]
    }
  ]
});

assert.strictEqual(normalizedTreeRuleSettings.groupRules.length, 1);
assert.strictEqual(normalizedTreeRuleSettings.groupRules[0].conditionTree.logic, 'and');
assert.strictEqual(normalizedTreeRuleSettings.groupRules[0].conditionTree.children[0].logic, 'or');
assert.strictEqual(backgroundSandbox.countConditionTreeConditions(normalizedTreeRuleSettings.groupRules[0].conditionTree), 3);

assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedTreeRuleSettings.groupRules[0], {
  title: '项目 A 仓库',
  url: 'https://github.com/my-org/project-a/issues',
  pinned: false
}), true);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedTreeRuleSettings.groupRules[0], {
  title: '项目 A 文档',
  url: 'https://docs.example.com/project-a/intro',
  pinned: false
}), true);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedTreeRuleSettings.groupRules[0], {
  title: '其他仓库',
  url: 'https://github.com/my-org/other/issues',
  pinned: false
}), false);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedTreeRuleSettings.groupRules[0], {
  title: '其他站点',
  url: 'https://jira.example.com/project-a',
  pinned: false
}), false);

const matchedProjectGroup = backgroundSandbox.getResolvedGroupInfo({
  title: '项目 A 问题',
  url: 'https://github.com/my-org/project-a/issues',
  pinned: false
}, normalizedRuleSettings);
assert.strictEqual(matchedProjectGroup.groupKey, 'custom:项目 A');
assert.strictEqual(matchedProjectGroup.title, '项目 A');
assert.strictEqual(matchedProjectGroup.ruleId, 'rule-old');

const fallbackProjectGroup = backgroundSandbox.getResolvedGroupInfo({
  title: '邮箱',
  url: 'https://mail.google.com/inbox',
  pinned: false
}, normalizedRuleSettings);
assert.strictEqual(fallbackProjectGroup.groupKey, 'google.com');
assert.strictEqual(fallbackProjectGroup.title, 'google.com');
assert.strictEqual(fallbackProjectGroup.ruleId, '');

assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedRuleSettings.groupRules[0], {
  title: '项目 A',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}), true);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedRuleSettings.groupRules[0], {
  title: '项目 A',
  url: 'https://github.com/my-org/project-a',
  pinned: true
}), false);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedRuleSettings.groupRules[0], {
  title: '项目 B',
  url: 'https://gitlab.com/my-org/project-a',
  pinned: false
}), false);

const boundaryRuleInput = {
  minTabsPerGroup: 4,
  groupRules: [
    {
      name: '精确匹配项目',
      targetTitle: '精确匹配项目',
      minTabsPerGroup: '',
      conditionTree: makeConditionTree([
        { field: 'primaryDomain', operator: 'equals', value: 'github.com' }
      ])
    },
    {
      name: '路径前缀项目',
      targetTitle: '路径前缀项目',
      conditionTree: makeConditionTree([
        { field: 'path', operator: 'startsWith', value: '/my-org' }
      ])
    },
    {
      name: '多条件项目',
      targetTitle: '多条件项目',
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'contains', value: 'github.com' },
        { field: 'path', operator: 'startsWith', value: '/missing' }
      ])
    },
    {
      name: '停用项目',
      enabled: false,
      targetTitle: '停用项目',
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'contains', value: 'github.com' }
      ])
    },
    {
      name: '标题兜底项目',
      targetTitle: '标题兜底项目',
      conditionTree: makeConditionTree([
        { field: 'title', operator: 'contains', value: '内部页面' }
      ])
    },
    {
      name: '条件截断项目',
      targetTitle: '条件截断项目',
      conditionTree: makeConditionTree([
        { field: 'title', operator: 'contains', value: '不会命中标题' },
        { field: 'url', operator: 'contains', value: '不会命中网址' },
        { field: 'hostname', operator: 'contains', value: '不会命中主机' },
        { field: 'primaryDomain', operator: 'equals', value: 'missing.example' },
        { field: 'path', operator: 'startsWith', value: '/missing' },
        { field: 'title', operator: 'contains', value: '第六条件可以命中' }
      ])
    }
  ]
};
const normalizedBoundaryRuleSettings = backgroundSandbox.normalizeSettings(boundaryRuleInput);
const normalizedBoundaryRuleSettingsAgain = backgroundSandbox.normalizeSettings(boundaryRuleInput);
const swappedBoundaryRuleInput = Object.assign({}, boundaryRuleInput, {
  groupRules: [
    boundaryRuleInput.groupRules[1],
    boundaryRuleInput.groupRules[0],
    ...boundaryRuleInput.groupRules.slice(2)
  ]
});
const normalizedSwappedBoundaryRuleSettings = backgroundSandbox.normalizeSettings(swappedBoundaryRuleInput);
const boundaryRuleIdMap = new Map(Array.from(normalizedBoundaryRuleSettings.groupRules, (rule) => [rule.targetTitle, rule.id]));
const swappedBoundaryRuleIdMap = new Map(Array.from(normalizedSwappedBoundaryRuleSettings.groupRules, (rule) => [rule.targetTitle, rule.id]));

assert.strictEqual(normalizedBoundaryRuleSettings.groupRules.length, 6);
assert.notStrictEqual(
  normalizedBoundaryRuleSettings.groupRules[0].id,
  normalizedBoundaryRuleSettings.groupRules[1].id
);
assert.strictEqual(
  normalizedBoundaryRuleSettings.groupRules[0].id,
  normalizedBoundaryRuleSettingsAgain.groupRules[0].id
);
assert.strictEqual(
  normalizedBoundaryRuleSettings.groupRules[1].id,
  normalizedBoundaryRuleSettingsAgain.groupRules[1].id
);
assert.strictEqual(boundaryRuleIdMap.get('精确匹配项目'), swappedBoundaryRuleIdMap.get('精确匹配项目'));
assert.strictEqual(boundaryRuleIdMap.get('路径前缀项目'), swappedBoundaryRuleIdMap.get('路径前缀项目'));

const duplicatedGeneratedIdSettings = backgroundSandbox.normalizeSettings({
  groupRules: [
    boundaryRuleInput.groupRules[0],
    boundaryRuleInput.groupRules[0]
  ]
});
assert.strictEqual(duplicatedGeneratedIdSettings.groupRules.length, 2);
assert.notStrictEqual(
  duplicatedGeneratedIdSettings.groupRules[0].id,
  duplicatedGeneratedIdSettings.groupRules[1].id
);
assert.strictEqual(
  duplicatedGeneratedIdSettings.groupRules[1].id,
  `${duplicatedGeneratedIdSettings.groupRules[0].id}-2`
);

const sameTargetDifferentIdentityInput = {
  groupRules: [
    {
      name: '同目标规则一',
      targetGroupKey: 'custom:同目标',
      targetTitle: '同目标',
      minTabsPerGroup: 1,
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'contains', value: 'github.com' }
      ])
    },
    {
      name: '同目标规则二',
      targetGroupKey: 'custom:同目标',
      targetTitle: '同目标',
      minTabsPerGroup: 2,
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'contains', value: 'github.com' }
      ])
    }
  ]
};
const normalizedSameTargetDifferentIdentitySettings = backgroundSandbox.normalizeSettings(sameTargetDifferentIdentityInput);
const normalizedSwappedSameTargetDifferentIdentitySettings = backgroundSandbox.normalizeSettings({
  groupRules: [
    sameTargetDifferentIdentityInput.groupRules[1],
    sameTargetDifferentIdentityInput.groupRules[0]
  ]
});
const sameTargetDifferentIdentityIdMap = new Map(Array.from(
  normalizedSameTargetDifferentIdentitySettings.groupRules,
  (rule) => [rule.name, rule.id]
));
const swappedSameTargetDifferentIdentityIdMap = new Map(Array.from(
  normalizedSwappedSameTargetDifferentIdentitySettings.groupRules,
  (rule) => [rule.name, rule.id]
));
assert.notStrictEqual(
  sameTargetDifferentIdentityIdMap.get('同目标规则一'),
  sameTargetDifferentIdentityIdMap.get('同目标规则二')
);
assert.strictEqual(
  sameTargetDifferentIdentityIdMap.get('同目标规则一'),
  swappedSameTargetDifferentIdentityIdMap.get('同目标规则一')
);
assert.strictEqual(
  sameTargetDifferentIdentityIdMap.get('同目标规则二'),
  swappedSameTargetDifferentIdentityIdMap.get('同目标规则二')
);

assert.strictEqual(
  backgroundSandbox.countConditionTreeConditions(normalizedBoundaryRuleSettings.groupRules[5].conditionTree),
  6
);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[5], {
  title: '第六条件可以命中',
  url: 'https://example.com/a',
  pinned: false
}), false);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[0], {
  title: '精确匹配',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}), true);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[1], {
  title: '路径前缀',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}), true);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[2], {
  title: '多条件',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}), false);
assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[3], {
  title: '停用项目',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}), false);

const fallbackThresholdGroup = backgroundSandbox.getResolvedGroupInfo({
  title: '精确匹配',
  url: 'https://github.com/my-org/project-a',
  pinned: false
}, normalizedBoundaryRuleSettings);
assert.strictEqual(fallbackThresholdGroup.minTabsPerGroup, 4);

assert.strictEqual(backgroundSandbox.doesRuleMatchTab(normalizedBoundaryRuleSettings.groupRules[4], {
  title: '内部页面标题',
  url: '不是有效网址',
  pinned: false
}), true);

assert.strictEqual(matchedProjectGroup.minTabsPerGroup, 1);

const domainGroupInfos = [{ ruleId: '' }, { ruleId: '' }];
assert.strictEqual(backgroundSandbox.shouldCreateNativeGroup(domainGroupInfos, backgroundSandbox.normalizeSettings({ minTabsPerGroup: 2 })), true);
assert.strictEqual(backgroundSandbox.shouldCreateNativeGroup(domainGroupInfos, backgroundSandbox.normalizeSettings({ minTabsPerGroup: 3 })), false);
assert.strictEqual(backgroundSandbox.shouldCreateNativeGroup(domainGroupInfos.slice(0, 1), backgroundSandbox.normalizeSettings({ minTabsPerGroup: 1 })), true);
assert.strictEqual(backgroundSandbox.getShortGroupTitle('google.com'), 'google');
assert.strictEqual(backgroundSandbox.getShortGroupTitle('example.com.cn'), 'example');
assert.strictEqual(backgroundSandbox.getShortGroupTitle('localhost'), 'localhost');
assert.strictEqual(backgroundSandbox.getShortGroupTitle('127.0.0.1'), '127.0.0.1');
assert.strictEqual(backgroundSandbox.getShortGroupTitle('其他'), '其他');

const conflictTitleMap = backgroundSandbox.buildGroupTitleMap(['foo.com', 'foo.net', 'google.com']);
assert.strictEqual(conflictTitleMap.get('foo.com'), 'foo.com');
assert.strictEqual(conflictTitleMap.get('foo.net'), 'foo.net');
assert.strictEqual(conflictTitleMap.get('google.com'), 'google');

const titledTabSnapshots = backgroundSandbox.buildTabSnapshots([
  { id: 101, title: '邮箱', url: 'https://mail.google.com/inbox', active: false, pinned: false, index: 0 },
  { id: 102, title: '站点一', url: 'https://foo.com', active: false, pinned: false, index: 1 },
  { id: 103, title: '站点二', url: 'https://foo.net', active: false, pinned: false, index: 2 }
]);
assert.deepStrictEqual(Array.from(titledTabSnapshots, (tab) => tab.groupTitle), ['google', 'foo.com', 'foo.net']);

const pendingUrlTabSnapshots = backgroundSandbox.buildTabSnapshots([
  { id: 104, title: '更新后待恢复页面', url: '', pendingUrl: 'https://a.ldxp.com/home', active: false, pinned: false, index: 0 },
  { id: 105, title: '更新后待恢复文档', pendingUrl: 'https://b.ldxp.com/docs', active: false, pinned: false, index: 1 }
]);
assert.deepStrictEqual(Array.from(pendingUrlTabSnapshots, (tab) => tab.url), [
  'https://a.ldxp.com/home',
  'https://b.ldxp.com/docs'
]);
assert.deepStrictEqual(Array.from(pendingUrlTabSnapshots, (tab) => tab.groupKey), ['ldxp.com', 'ldxp.com']);
assert.deepStrictEqual(Array.from(pendingUrlTabSnapshots, (tab) => tab.groupTitle), ['ldxp', 'ldxp']);

const batchNormalizationSettings = {
  minTabsPerGroup: 2,
  priorityGroups: [],
  groupRules: Array.from({ length: 10 }, (_, index) => ({
    id: `batch-rule-${index}`,
    name: `批量规则 ${index}`,
    enabled: true,
    targetGroupKey: `custom:批量规则 ${index}`,
    targetTitle: `批量规则 ${index}`,
    conditionTree: makeConditionTree([
      { field: 'hostname', operator: 'contains', value: `never-match-${index}.invalid` }
    ])
  }))
};
const batchNormalizationTabs = Array.from({ length: 60 }, (_, index) => ({
  id: 8000 + index,
  title: `批量标签 ${index}`,
  url: `https://site-${index}.example-${index}.com/page`,
  active: false,
  pinned: false,
  index
}));

let groupingUrlParseCount = 0;
const OriginalGroupingUrl = backgroundSandbox.URL;
backgroundSandbox.URL = class CountingUrl extends OriginalGroupingUrl {
  constructor(...args) {
    super(...args);
    groupingUrlParseCount += 1;
  }
};
backgroundSandbox.buildTabSnapshots(batchNormalizationTabs, batchNormalizationSettings);
backgroundSandbox.URL = OriginalGroupingUrl;
assert.strictEqual(groupingUrlParseCount, batchNormalizationTabs.length);

backgroundNormalizeSettingsCallCount = 0;
backgroundResolvedGroupInfoCallCount = 0;
backgroundSandbox.buildOrganizedTabs(batchNormalizationTabs, batchNormalizationSettings);
assert.strictEqual(backgroundNormalizeSettingsCallCount, 1);
assert.strictEqual(backgroundResolvedGroupInfoCallCount, batchNormalizationTabs.length);

backgroundNormalizeSettingsCallCount = 0;
backgroundSandbox.buildGroupSummaries(batchNormalizationTabs, batchNormalizationSettings);
assert.strictEqual(backgroundNormalizeSettingsCallCount, 1);

assert.strictEqual(typeof backgroundSandbox.activateTabAcrossWindows, 'function');

const visibleGroupSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 201, url: 'https://mail.google.com/inbox', pinned: false, index: 0 },
  { id: 202, url: 'https://docs.google.com/document', pinned: false, index: 1 },
  { id: 203, url: 'https://solo.example.com', pinned: false, index: 2 },
  { id: 204, url: 'https://pinned.example.net', pinned: true, index: 3 }
], { minTabsPerGroup: 2, priorityGroups: [] });
assert.deepStrictEqual(Array.from(visibleGroupSummaries, (group) => group.groupKey), ['google.com']);
assert.strictEqual(visibleGroupSummaries[0].title, 'google');

const organizedTabsWithSoloFirst = backgroundSandbox.buildOrganizedTabs([
  { id: 301, url: 'https://solo.example.com', pinned: false, index: 0 },
  { id: 302, url: 'https://mail.google.com/inbox', pinned: false, index: 1 },
  { id: 303, url: 'https://docs.google.com/document', pinned: false, index: 2 },
  { id: 304, url: 'https://github.com/example/repo', pinned: false, index: 3 },
  { id: 305, url: 'https://github.com/example/repo/issues', pinned: false, index: 4 },
  { id: 306, url: 'https://fixed.example.com', pinned: true, index: 5 }
], {
  minTabsPerGroup: 2,
  // 历史配置里可能残留单标签星标，排序仍应以真实会创建原生分组的主域名优先。
  priorityGroups: [{ groupKey: 'example.com' }]
});
assert.deepStrictEqual(Array.from(organizedTabsWithSoloFirst, (tab) => tab.id), [306, 303, 302, 304, 305, 301]);

const organizedTabsWithSavedPriorityOrder = backgroundSandbox.buildOrganizedTabs([
  { id: 311, url: 'https://mail.google.com/inbox', pinned: false, index: 0 },
  { id: 312, url: 'https://docs.google.com/document', pinned: false, index: 1 },
  { id: 313, url: 'https://github.com/example/repo', pinned: false, index: 2 },
  { id: 314, url: 'https://github.com/example/repo/issues', pinned: false, index: 3 }
], {
  minTabsPerGroup: 2,
  priorityGroups: [
    { groupKey: 'google.com', sortOrder: 1 },
    { groupKey: 'github.com', sortOrder: 0 }
  ]
});
// 显式保存的优先分组顺序必须覆盖当前标签栏顺序，否则高级管理里的排序按钮没有实际意义。
assert.deepStrictEqual(Array.from(organizedTabsWithSavedPriorityOrder, (tab) => tab.id), [313, 314, 312, 311]);

const customRuleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a-github',
      name: '项目 A 仓库',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'github.com' }]),
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-project-a-doc',
      name: '项目 A 文档',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'docs.example.com' }]),
      createdAt: 2,
      updatedAt: 2
    }
  ]
});

const customOrganizedTabs = backgroundSandbox.buildOrganizedTabs([
  { id: 401, title: '零散', url: 'https://solo.example.com', pinned: false, index: 0 },
  { id: 402, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, index: 1 },
  { id: 403, title: '其他', url: 'https://other.example.com', pinned: false, index: 2 },
  { id: 404, title: '文档', url: 'https://docs.example.com/project-a', pinned: false, index: 3 }
], customRuleSettings);
const customOrganizedIds = Array.from(customOrganizedTabs, (tab) => tab.id);
assert.strictEqual(Math.abs(customOrganizedIds.indexOf(402) - customOrganizedIds.indexOf(404)), 1);

const orRuleOrganizedTabs = backgroundSandbox.buildOrganizedTabs([
  { id: 701, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, index: 0 },
  { id: 702, title: '普通', url: 'https://other.example.com/a', pinned: false, index: 1 },
  { id: 703, title: '文档', url: 'https://docs.example.com/project-a', pinned: false, index: 2 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 2,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a-or',
      name: '项目 A',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: null,
      conditionTree: {
        type: 'group',
        logic: 'or',
        children: [
          { type: 'condition', field: 'hostname', operator: 'contains', value: 'github.com' },
          { type: 'condition', field: 'hostname', operator: 'contains', value: 'docs.example.com' }
        ]
      },
      createdAt: 1,
      updatedAt: 1
    }
  ]
}));
// 同一自定义分组内继续沿用完整主机名排序，因此这里断言聚拢结果而不是输入顺序。
assert.deepStrictEqual(Array.from(orRuleOrganizedTabs, (tab) => tab.id), [703, 701, 702]);

const customGroupSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 411, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, index: 0 },
  { id: 412, title: '文档', url: 'https://docs.example.com/project-a', pinned: false, index: 1 }
], customRuleSettings);
assert.strictEqual(customGroupSummaries.length, 0);

const customRuleThresholdSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 421, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, index: 0 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a-one',
      name: '项目 A',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: 1,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'github.com' }]),
      createdAt: 1,
      updatedAt: 1
    }
  ]
}));
assert.strictEqual(customRuleThresholdSummaries.length, 1);
assert.strictEqual(customRuleThresholdSummaries[0].groupKey, 'custom:项目 A');
assert.strictEqual(customRuleThresholdSummaries[0].title, '项目 A');

const firstMatchedRuleThresholdSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 431, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, index: 0 },
  { id: 432, title: '文档', url: 'https://docs.example.com/project-a', pinned: false, index: 1 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a-github',
      name: '项目 A 仓库',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: 3,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'github.com' }]),
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-project-a-doc',
      name: '项目 A 文档',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      minTabsPerGroup: 1,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'docs.example.com' }]),
      createdAt: 2,
      updatedAt: 2
    }
  ]
}));
assert.strictEqual(firstMatchedRuleThresholdSummaries.length, 0);

const customTabSnapshots = backgroundSandbox.buildTabSnapshots([
  { id: 441, title: '仓库', url: 'https://github.com/my-org/project-a', active: false, pinned: false, index: 0 }
], customRuleSettings);
assert.strictEqual(customTabSnapshots[0].groupKey, 'custom:项目 A');
assert.strictEqual(customTabSnapshots[0].groupTitle, '项目 A');

const sameTargetDifferentTitleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 2,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-same-target-one',
      name: '同组规则一',
      enabled: true,
      targetGroupKey: 'custom:同组',
      targetTitle: '标题一',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'one.example.com' }]),
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-same-target-two',
      name: '同组规则二',
      enabled: true,
      targetGroupKey: 'custom:同组',
      targetTitle: '标题二',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'two.example.com' }]),
      createdAt: 2,
      updatedAt: 2
    }
  ]
});
const sameTargetDifferentTitleTabs = [
  { id: 445, title: '规则一标签', url: 'https://one.example.com/a', active: false, pinned: false, index: 0 },
  { id: 446, title: '规则二标签', url: 'https://two.example.com/a', active: false, pinned: false, index: 1 }
];
const sameTargetDifferentTitleSnapshots = backgroundSandbox.buildTabSnapshots(
  sameTargetDifferentTitleTabs,
  sameTargetDifferentTitleSettings
);
const reversedSameTargetDifferentTitleSnapshots = backgroundSandbox.buildTabSnapshots(
  [...sameTargetDifferentTitleTabs].reverse(),
  sameTargetDifferentTitleSettings
);
assert.deepStrictEqual(Array.from(sameTargetDifferentTitleSnapshots, (tab) => tab.groupTitle), ['标题一', '标题一']);
assert.deepStrictEqual(Array.from(reversedSameTargetDifferentTitleSnapshots, (tab) => tab.groupTitle), ['标题一', '标题一']);
const secondRuleOnlySnapshots = backgroundSandbox.buildTabSnapshots(
  [sameTargetDifferentTitleTabs[1]],
  sameTargetDifferentTitleSettings
);
assert.strictEqual(secondRuleOnlySnapshots[0].groupTitle, '标题一');
const secondRuleOnlyClosedSnapshots = backgroundSandbox.buildRecentlyClosedTabSnapshots([
  {
    lastModified: 1710000000,
    tab: {
      sessionId: 'closed-same-target-two',
      title: sameTargetDifferentTitleTabs[1].title,
      url: sameTargetDifferentTitleTabs[1].url
    }
  }
], sameTargetDifferentTitleSettings);
assert.strictEqual(secondRuleOnlyClosedSnapshots[0].groupTitle, '标题一');

const sameTargetDifferentTitleSummaries = backgroundSandbox.buildGroupSummaries(
  sameTargetDifferentTitleTabs,
  sameTargetDifferentTitleSettings
);
const reversedSameTargetDifferentTitleSummaries = backgroundSandbox.buildGroupSummaries(
  [...sameTargetDifferentTitleTabs].reverse(),
  sameTargetDifferentTitleSettings
);
assert.strictEqual(sameTargetDifferentTitleSummaries.length, 1);
assert.strictEqual(reversedSameTargetDifferentTitleSummaries.length, 1);
assert.strictEqual(sameTargetDifferentTitleSummaries[0].title, '标题一');
assert.strictEqual(reversedSameTargetDifferentTitleSummaries[0].title, '标题一');

const overshadowedDomainTitleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 1,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a-first',
      name: '项目 A 优先规则',
      enabled: true,
      targetGroupKey: 'custom:项目A',
      targetTitle: '项目A',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'path', operator: 'startsWith', value: '/my-org/project-a' }]),
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-github-lower',
      name: '低优先级代码仓库规则',
      enabled: true,
      targetGroupKey: 'github.com',
      targetTitle: '代码仓库',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'path', operator: 'startsWith', value: '/my-org/project-a' }]),
      createdAt: 2,
      updatedAt: 2
    }
  ]
});
const overshadowedDomainTitleSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 447, title: '项目仓库', url: 'https://github.com/my-org/project-a', active: false, pinned: false, index: 0 },
  { id: 448, title: '普通仓库', url: 'https://github.com/other-org/other', active: false, pinned: false, index: 1 }
], overshadowedDomainTitleSettings);
const overshadowedGithubSummary = overshadowedDomainTitleSummaries.find((summary) => summary.groupKey === 'github.com');
assert.strictEqual(overshadowedGithubSummary.title, 'github');

const domainKeyCustomTitleSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 2,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-github-project',
      name: '代码仓库规则',
      enabled: true,
      targetGroupKey: 'github.com',
      targetTitle: '代码仓库',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'path', operator: 'startsWith', value: '/my-org/project-a' }]),
      createdAt: 1,
      updatedAt: 1
    }
  ]
});
const mixedGithubTabs = [
  { id: 451, title: '项目仓库', url: 'https://github.com/my-org/project-a', active: false, pinned: false, index: 0 },
  { id: 452, title: '普通仓库', url: 'https://github.com/other-org/other', active: false, pinned: false, index: 1 }
];
const domainKeyCustomTitleSnapshots = backgroundSandbox.buildTabSnapshots(mixedGithubTabs, domainKeyCustomTitleSettings);
assert.deepStrictEqual(Array.from(domainKeyCustomTitleSnapshots, (tab) => tab.groupKey), ['github.com', 'github.com']);
assert.deepStrictEqual(Array.from(domainKeyCustomTitleSnapshots, (tab) => tab.groupTitle), ['代码仓库', '代码仓库']);

const domainKeyCustomTitleSummaries = backgroundSandbox.buildGroupSummaries(mixedGithubTabs, domainKeyCustomTitleSettings);
assert.strictEqual(domainKeyCustomTitleSummaries.length, 1);
assert.strictEqual(domainKeyCustomTitleSummaries[0].groupKey, 'github.com');
assert.strictEqual(domainKeyCustomTitleSummaries[0].title, '代码仓库');

const laterMatchedDomainKeyThresholdSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-github-threshold',
      name: '代码仓库阈值规则',
      enabled: true,
      targetGroupKey: 'github.com',
      targetTitle: '代码仓库',
      minTabsPerGroup: 1,
      conditionTree: makeConditionTree([{ field: 'path', operator: 'startsWith', value: '/my-org/project-a' }]),
      createdAt: 1,
      updatedAt: 1
    }
  ]
});
const laterMatchedDomainKeyThresholdSummaries = backgroundSandbox.buildGroupSummaries([
  { id: 461, title: '普通仓库', url: 'https://github.com/other-org/other', active: false, pinned: false, index: 0 },
  { id: 462, title: '项目仓库', url: 'https://github.com/my-org/project-a', active: false, pinned: false, index: 1 }
], laterMatchedDomainKeyThresholdSettings);
assert.strictEqual(laterMatchedDomainKeyThresholdSummaries.length, 1);
assert.strictEqual(laterMatchedDomainKeyThresholdSummaries[0].groupKey, 'github.com');
assert.strictEqual(laterMatchedDomainKeyThresholdSummaries[0].title, '代码仓库');

const overlappingThresholdSettings = backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  groupRules: ['日报表', '报表'].map((value, index) => ({
    id: `report-${index}`, name: value, targetTitle: '报表组',
    minTabsPerGroup: index === 0 ? null : 1,
    conditionTree: makeConditionTree([{ field: 'title', operator: 'contains', value }])
  }))
});
const dailyReport = { id: 1, title: '日报表', url: 'https://report.test/', windowId: 1, groupId: -1, index: 0 };
assert.strictEqual(backgroundSandbox.getResolvedGroupInfo(dailyReport, overlappingThresholdSettings).ruleId, 'report-0');
assert.strictEqual(backgroundSandbox.buildGroupSummaries([dailyReport], overlappingThresholdSettings).length, 0);
const weeklyReport = { ...dailyReport, id: 2, title: '周报表', index: 1 };
assert.strictEqual(backgroundSandbox.buildGroupSummaries([dailyReport, weeklyReport], overlappingThresholdSettings).length, 1);

const mixedRuleOrganizedTabs = backgroundSandbox.buildOrganizedTabs([
  { id: 471, title: '普通仓库', url: 'https://github.com/other-org/other', active: false, pinned: false, index: 0 },
  { id: 472, title: '其他项目', url: 'https://jira.example.com/browse/ONE', active: false, pinned: false, index: 1 },
  { id: 473, title: '项目仓库', url: 'https://github.com/my-org/project-a', active: false, pinned: false, index: 2 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-github-path',
      name: '代码仓库规则',
      enabled: true,
      targetGroupKey: 'github.com',
      targetTitle: '代码仓库',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'path', operator: 'startsWith', value: '/my-org/project-a' }]),
      createdAt: 1,
      updatedAt: 1
    },
    {
      id: 'rule-jira-project',
      name: '其他项目规则',
      enabled: true,
      targetGroupKey: 'custom:其他项目',
      targetTitle: '其他项目',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'jira.example.com' }]),
      createdAt: 2,
      updatedAt: 2
    }
  ]
}));
const mixedRuleOrganizedIds = Array.from(mixedRuleOrganizedTabs, (tab) => tab.id);
const firstGithubPosition = mixedRuleOrganizedIds.indexOf(471);
const secondGithubPosition = mixedRuleOrganizedIds.indexOf(473);
assert.strictEqual(Math.abs(firstGithubPosition - secondGithubPosition), 1);

const customAndDomainGroupedOrderTabs = backgroundSandbox.buildOrganizedTabs([
  { id: 481, title: '普通一', url: 'https://zeta.example.com/a', active: false, pinned: false, index: 0 },
  { id: 482, title: '自定义一', url: 'https://alpha.example.com/a', active: false, pinned: false, index: 1 },
  { id: 483, title: '普通二', url: 'https://zeta.example.com/b', active: false, pinned: false, index: 2 },
  { id: 484, title: '自定义二', url: 'https://beta.example.com/b', active: false, pinned: false, index: 3 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 2,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-custom-order',
      name: '自定义排序规则',
      enabled: true,
      targetGroupKey: 'custom:排序分组',
      targetTitle: '排序分组',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'title', operator: 'contains', value: '自定义' }]),
      createdAt: 1,
      updatedAt: 1
    }
  ]
}));
assert.deepStrictEqual(Array.from(customAndDomainGroupedOrderTabs, (tab) => tab.id).slice(0, 2), [481, 483]);

backgroundHostnameKeyCalls = new Map();
const customHostnameSortedTabs = backgroundSandbox.buildOrganizedTabs([
  { id: 491, title: '乙', url: 'https://b.example.com/a', active: false, pinned: false, index: 0 },
  { id: 492, title: '甲', url: 'https://a.example.com/a', active: false, pinned: false, index: 1 }
], backgroundSandbox.normalizeSettings({
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-custom-hostname',
      name: '同组主机排序规则',
      enabled: true,
      targetGroupKey: 'custom:同组主机',
      targetTitle: '同组主机',
      minTabsPerGroup: null,
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'example.com' }]),
      createdAt: 1,
      updatedAt: 1
    }
  ]
}));
assert.deepStrictEqual(Array.from(customHostnameSortedTabs, (tab) => tab.id), [492, 491]);
assert.strictEqual(backgroundHostnameKeyCalls.size, 2);
assert.ok(Array.from(backgroundHostnameKeyCalls.values()).every((count) => count === 1));

backgroundHostnameKeyCalls = new Map();
backgroundSandbox.buildOrganizedTabs([
  { id: 493, title: '甲', url: 'https://alpha.example.com/a', active: false, pinned: false, index: 0 },
  { id: 494, title: '乙', url: 'https://beta.example.org/b', active: false, pinned: false, index: 1 }
], backgroundSandbox.normalizeSettings({ minTabsPerGroup: 2, priorityGroups: [], groupRules: [] }));
assert.strictEqual(backgroundHostnameKeyCalls.size, 0);

const samePrimaryDomainUrls = [
  'https://mail.google.com/inbox',
  'https://docs.google.com/document',
  'https://calendar.google.com/calendar'
];
const sortedSamePrimaryDomainUrls = [...samePrimaryDomainUrls].sort((left, right) => {
  const leftHostname = backgroundSandbox.getHostnameKey(left);
  const rightHostname = backgroundSandbox.getHostnameKey(right);

  // 同一主域名内按完整子域名排序，能让一个网站的不同产品稳定排列。
  return leftHostname.localeCompare(rightHostname, 'zh-CN');
});

assert.deepStrictEqual(sortedSamePrimaryDomainUrls, [
  'https://calendar.google.com/calendar',
  'https://docs.google.com/document',
  'https://mail.google.com/inbox'
]);

const duplicateTabs = [
  { id: 1, title: '文章', url: 'https://example.com/a?utm_source=news&x=1', active: false, pinned: false, index: 0 },
  { id: 2, title: '文章副本', url: 'https://example.com/a?x=1&utm_medium=email', active: true, pinned: false, index: 1 },
  { id: 3, title: '文章固定', url: 'https://example.com/a?x=1&utm_campaign=spring', active: false, pinned: true, index: 2 },
  { id: 4, title: '不同锚点', url: 'https://example.com/a?x=1#section', active: false, pinned: false, index: 3 }
];

assert.strictEqual(
  backgroundSandbox.normalizeUrlForDuplicate('https://example.com/a?utm_source=news&x=1'),
  'https://example.com/a?x=1'
);
assert.strictEqual(
  backgroundSandbox.normalizeUrlForDuplicate('https://example.com/a?x=1#section'),
  'https://example.com/a?x=1#section'
);
assert.notStrictEqual(
  backgroundSandbox.normalizeUrlForDuplicate('https://example.com/a?ref=main'),
  backgroundSandbox.normalizeUrlForDuplicate('https://example.com/a?ref=release')
);
assert.strictEqual(
  backgroundSandbox.normalizeUrlForDuplicate('https://example.com/a?%75tm_source=x&flag&file=%D6%D0&x=%2f&gclid=y#part'),
  'https://example.com/a?flag&file=%D6%D0&x=%2f#part'
);
assert.strictEqual(
  backgroundSandbox.normalizeUrlForDuplicate('data:text/plain,plan?utm_source=Jan'),
  'data:text/plain,plan?utm_source=Jan'
);

const duplicateGroups = backgroundSandbox.buildDuplicateGroups(duplicateTabs);
assert.strictEqual(duplicateGroups.length, 1);
assert.strictEqual(duplicateGroups[0].reason, '忽略追踪参数后重复');
assert.strictEqual(duplicateGroups[0].keepTabId, 3);
// vm 沙箱返回的数组原型不同，转成本上下文数组后再比较内容，避免误判业务结果。
assert.deepStrictEqual(Array.from(duplicateGroups[0].closeTabIds), [1]);

const protectedDuplicateGroups = backgroundSandbox.buildDuplicateGroups([
  { id: 21, title: '保留页面', url: 'https://example.com/protected', active: false, pinned: false, audible: false, index: 0 },
  { id: 22, title: '播放页面', url: 'https://example.com/protected', active: false, pinned: false, audible: true, index: 1 },
  { id: 23, title: '跳转页面', url: 'https://example.com/protected', pendingUrl: 'https://example.com/next', active: false, pinned: false, audible: false, index: 2 }
]);
assert.strictEqual(protectedDuplicateGroups.length, 1);
assert.deepStrictEqual(Array.from(protectedDuplicateGroups[0].closeTabIds), [21]);

const exactDuplicateGroups = backgroundSandbox.buildDuplicateGroups([
  { id: 10, title: '同页', url: 'https://example.com/same', active: false, pinned: false, index: 2 },
  { id: 11, title: '同页', url: 'https://example.com/same', active: false, pinned: false, index: 1 }
]);
assert.strictEqual(exactDuplicateGroups[0].reason, '完整网址重复');
assert.strictEqual(exactDuplicateGroups[0].keepTabId, 11);

const popupPath = path.join(rootDir, 'popup.js');
const popupUnifiedSearchSettings = {
  minTabsPerGroup: 3,
  priorityGroups: [],
  groupRules: [
    {
      id: 'rule-project-a',
      name: '项目 A',
      enabled: true,
      targetGroupKey: 'custom:项目 A',
      targetTitle: '项目 A',
      conditionTree: makeConditionTree([
        { field: 'hostname', operator: 'equals', value: 'github.com' }
      ])
    }
  ]
};
const popupChromeCalls = {
  messages: [],
  tabQueries: [],
  storageGets: [],
  storageSets: [],
  commandReads: 0,
  createdTabs: [],
  sessionChangedListeners: []
};
const popupElements = new Map();
const popupDocumentListeners = new Map();
const popupStoredState = {};

function createPopupTestElement() {
  return {
    addEventListener() {},
    appendChild() {},
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    focus() {},
    select() {},
    scrollIntoView() {},
    classList: {
      toggle() {},
      add() {},
      remove() {}
    },
    attributes: {},
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    disabled: false
  };
}

let popupCommandList = [
  { name: '_execute_action', shortcut: 'Alt+Shift+L' },
  { name: 'organize-tabs', shortcut: 'Alt+Shift+Y' }
];
let popupCloseCount = 0;
const popupSandbox = {
  console,
  URL,
  document: {
    documentElement: {
      dataset: {}
    },
    addEventListener(type, listener) {
      popupDocumentListeners.set(type, listener);
    },
    getElementById(id) {
      if (!popupElements.has(id)) {
        popupElements.set(id, createPopupTestElement());
      }

      return popupElements.get(id);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    createElement() {
      return {
        className: '',
        dataset: {},
        classList: {
          toggle() {}
        },
        addEventListener() {},
        appendChild() {},
        setAttribute() {},
        querySelectorAll() {
          return [];
        },
        set innerHTML(value) {
          this.html = value;
        },
        get innerHTML() {
          return this.html || '';
        }
      };
    }
  },
  chrome: {
    runtime: {
      sendMessage(message) {
        popupChromeCalls.messages.push(message);
        return Promise.resolve({ ok: true, payload: {} });
      }
    },
    commands: {
      async getAll() {
        popupChromeCalls.commandReads += 1;
        return popupCommandList;
      }
    },
    sessions: {
      onChanged: {
        addListener(listener) {
          popupChromeCalls.sessionChangedListeners.push(listener);
        }
      }
    },
    tabs: {
      async create(createProperties) {
        popupChromeCalls.createdTabs.push(createProperties);
        return { id: 204, ...createProperties };
      },
      async query(queryInfo) {
        popupChromeCalls.tabQueries.push(queryInfo);

        const allTabs = [
          { id: 201, title: '邮箱', url: 'https://mail.google.com/inbox', active: true, pinned: false, index: 0, windowId: 10, groupId: -1, lastAccessed: 500 },
          { id: 202, title: '文档', url: 'https://docs.google.com/document/1', active: false, pinned: false, index: 1, windowId: 10, groupId: -1 },
          { id: 203, title: '代码仓库', url: 'https://github.com/example/project-a', active: false, pinned: false, audible: true, index: 0, windowId: 20, groupId: -1 }
        ];

        return allTabs.filter((tab) => {
          return (!queryInfo || !queryInfo.currentWindow || tab.windowId === 10)
            && (!queryInfo || !queryInfo.active || tab.active);
        });
      }
    },
    storage: {
      session: makeSessionStorage(),
      local: {
        async get(keys) {
          popupChromeCalls.storageGets.push(keys);
          const stored = Object.assign({
            'tabgod.settings': popupUnifiedSearchSettings,
            'tabgod.colorScheme': 'violet'
          }, popupStoredState);
          return keys.reduce((result, key) => {
            if (Object.prototype.hasOwnProperty.call(stored, key)) {
              result[key] = stored[key];
            }
            return result;
          }, {});
        },
        async set(values) {
          popupChromeCalls.storageSets.push(values);
          Object.assign(popupStoredState, values);
        }
      }
    }
  },
  window: {
    close() {
      popupCloseCount += 1;
    },
    prompt() {
      return null;
    },
    confirm() {
      return false;
    }
  },
  Intl,
  Date,
  Number,
  String,
  Array,
  Set,
  Map,
  Promise
};

vm.createContext(popupSandbox);
vm.runInContext(groupingContent, popupSandbox, { filename: 'grouping.js' });
vm.runInContext(fs.readFileSync(popupPath, 'utf8'), popupSandbox, { filename: 'popup.js' });
assert.strictEqual(popupSandbox.formatRecentAccessTime(recentlyClosedSnapshots[0].closedAt, 1710000010000), '刚刚');

async function assertPopupPaintBeforeBrowserDataContract() {
  const domContentLoaded = popupDocumentListeners.get('DOMContentLoaded');
  const scheduledFrames = [];
  const scheduledTimers = [];
  const originalRequestAnimationFrame = popupSandbox.window.requestAnimationFrame;
  const originalSetTimeout = popupSandbox.window.setTimeout;

  assert.strictEqual(typeof domContentLoaded, 'function');
  popupChromeCalls.tabQueries.length = 0;
  popupChromeCalls.storageGets.length = 0;
  popupChromeCalls.commandReads = 0;
  popupChromeCalls.sessionChangedListeners.length = 0;
  popupSandbox.window.requestAnimationFrame = (callback) => {
    scheduledFrames.push(callback);
    return scheduledFrames.length;
  };
  popupSandbox.window.setTimeout = (callback) => {
    scheduledTimers.push(callback);
    return scheduledTimers.length;
  };

  try {
    domContentLoaded();
    assert.strictEqual(popupChromeCalls.tabQueries.length, 0, '首绘前不应读取标签页');
    assert.strictEqual(popupChromeCalls.storageGets.length, 0, '首绘前不应读取本地数据');
    assert.strictEqual(popupChromeCalls.commandReads, 0, '首绘前不应读取快捷键');
    assert.strictEqual(scheduledFrames.length, 1);

    scheduledFrames.shift()();
    assert.strictEqual(popupChromeCalls.tabQueries.length, 0, '第一帧回调后应先让浏览器绘制');
    assert.strictEqual(popupChromeCalls.storageGets.length, 0, '第一帧回调后应先让浏览器绘制');
    assert.strictEqual(popupChromeCalls.commandReads, 0, '第一帧回调后应先让浏览器绘制');
    assert.strictEqual(scheduledFrames.length, 1);

    scheduledFrames.shift()();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepStrictEqual({ ...popupChromeCalls.tabQueries[0] }, { currentWindow: true });
    assert.strictEqual(popupChromeCalls.storageGets.length, 1);
    assert.strictEqual(popupChromeCalls.commandReads, 1);
  } finally {
    popupSandbox.window.requestAnimationFrame = originalRequestAnimationFrame;
    popupSandbox.window.setTimeout = originalSetTimeout;
    popupChromeCalls.tabQueries.length = 0;
    popupChromeCalls.storageGets.length = 0;
    popupChromeCalls.commandReads = 0;
    popupChromeCalls.sessionChangedListeners.length = 0;
    vm.runInContext('state.duplicateOverviewScheduled = false;', popupSandbox);
  }
}

async function assertPopupProgressiveInitialLoadContract() {
  popupChromeCalls.tabQueries.length = 0;
  popupChromeCalls.storageGets.length = 0;

  const queryTabs = popupSandbox.chrome.tabs.query.bind(popupSandbox.chrome.tabs);
  const scheduledTasks = [];
  const originalSetTimeout = popupSandbox.window.setTimeout;
  let allTabsQueryStarted = false;
  let releaseAllTabs;
  const allTabsReady = new Promise((resolve) => {
    releaseAllTabs = resolve;
  });

  popupSandbox.window.setTimeout = (callback) => {
    scheduledTasks.push(callback);
    return scheduledTasks.length;
  };
  popupSandbox.chrome.tabs.query = async (queryInfo) => {
    if (Object.keys(queryInfo || {}).length === 0) {
      allTabsQueryStarted = true;
      await allTabsReady;
    }

    return queryTabs(queryInfo);
  };
  vm.runInContext(`
    state.tabs = [];
    state.overview = { allTabCount: 0, windowCount: 0, duplicateCount: 0 };
  `, popupSandbox);

  try {
    let initialLoadSettled = false;
    const initialLoad = popupSandbox.loadState({ progressive: true, skipDuplicateOverview: true })
      .then(() => {
        initialLoadSettled = true;
      });
    await new Promise((resolve) => setImmediate(resolve));

    assert.strictEqual(initialLoadSettled, true, '首屏不应等待全部窗口标签查询');
    await initialLoad;
    assert.strictEqual(vm.runInContext('state.tabs.length', popupSandbox), 2);
    assert.strictEqual(vm.runInContext('state.busy', popupSandbox), false);
    assert.strictEqual(popupChromeCalls.tabQueries.length, 1);
    assert.deepStrictEqual({ ...popupChromeCalls.tabQueries[0] }, { currentWindow: true });
    assert.strictEqual(scheduledTasks.length, 1);

    const fullLoad = scheduledTasks.shift()();
    await new Promise((resolve) => setImmediate(resolve));
    assert.strictEqual(vm.runInContext('state.tabs.length', popupSandbox), 2);
    assert.strictEqual(allTabsQueryStarted, true);
    assert.strictEqual(popupChromeCalls.tabQueries.length, 1);

    releaseAllTabs();
    await fullLoad;
    assert.strictEqual(popupChromeCalls.tabQueries.length, 2);
    assert.deepStrictEqual({ ...popupChromeCalls.tabQueries[1] }, {});
    assert.strictEqual(vm.runInContext('state.tabs.length', popupSandbox), 3);
    assert.strictEqual(vm.runInContext('state.overview.allTabCount', popupSandbox), 3);

    const staleVersion = vm.runInContext('state.loadVersion', popupSandbox);
    popupSandbox.loadAllTabsAfterInitialRender(staleVersion);
    const staleLoad = scheduledTasks.shift()();
    vm.runInContext('state.loadVersion += 1; state.tabs = [{ id: 999 }];', popupSandbox);
    await staleLoad;
    assert.strictEqual(vm.runInContext('state.tabs[0].id', popupSandbox), 999);
  } finally {
    releaseAllTabs();
    popupSandbox.chrome.tabs.query = queryTabs;
    popupSandbox.window.setTimeout = originalSetTimeout;
  }
}

async function assertPopupUnifiedSearchStateContract() {
  popupChromeCalls.messages.length = 0;
  popupChromeCalls.tabQueries.length = 0;
  popupChromeCalls.storageGets.length = 0;

  const queryTabs = popupSandbox.chrome.tabs.query.bind(popupSandbox.chrome.tabs);
  let releaseTabQueries;
  const tabQueriesReady = new Promise((resolve) => {
    releaseTabQueries = resolve;
  });
  popupSandbox.chrome.tabs.query = async (queryInfo) => {
    await tabQueriesReady;
    return queryTabs(queryInfo);
  };
  popupSandbox.document.documentElement.dataset.colorScheme = 'teal';
  const pendingState = popupSandbox.loadPopupStateFromBrowser();
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(popupSandbox.document.documentElement.dataset.colorScheme, 'violet');
  releaseTabQueries();
  await pendingState;
  popupSandbox.chrome.tabs.query = queryTabs;
  popupChromeCalls.tabQueries.length = 0;
  popupChromeCalls.storageGets.length = 0;

  const localState = await popupSandbox.loadPopupStateFromBrowser();

  // 搜索首屏直接读取浏览器状态，同时通过共享脚本复用后台的完整分组语义。
  assert.strictEqual(popupChromeCalls.messages.length, 0);
  assert.strictEqual(popupChromeCalls.tabQueries.length, 2);
  assert.strictEqual(popupChromeCalls.storageGets.length, 1);
  assert.deepStrictEqual({ ...popupChromeCalls.tabQueries[0] }, { currentWindow: true, active: true });
  assert.deepStrictEqual(Array.from(popupChromeCalls.storageGets[0]), [
    'tabgod.settings',
    'tabgod.colorScheme'
  ]);
  assert.strictEqual(localState.tabs.length, 3);
  assert.strictEqual(localState.tabs[0].groupKey, 'google.com');
  assert.strictEqual(localState.tabs[0].groupTitle, 'google');
  assert.strictEqual(localState.tabs[2].groupKey, 'custom:项目 A');
  assert.strictEqual(localState.tabs[2].groupTitle, '项目 A');
  assert.strictEqual(localState.settings.minTabsPerGroup, 3);
  assert.strictEqual(localState.overview.allTabCount, 3);
  assert.strictEqual(localState.recentlyClosedTabs.length, 0);
  assert.strictEqual(localState.colorScheme, 'violet');
  assert.strictEqual(localState.tabs[1].lastAccessedAt, 0);
  assert.strictEqual(localState.tabs[2].audible, true);
  assert.strictEqual(popupSandbox.normalizeColorScheme('unknown'), 'teal');
  assert.strictEqual(popupSandbox.applyColorScheme('navy'), 'navy');
  assert.strictEqual(popupSandbox.document.documentElement.dataset.colorScheme, 'navy');
  await popupSandbox.updateColorScheme('indigo');
  assert.strictEqual(popupSandbox.document.documentElement.dataset.colorScheme, 'indigo');
  assert.strictEqual(popupStoredState['tabgod.colorScheme'], 'indigo');
  assert.strictEqual(popupElements.get('colorSchemeStatus').textContent, '已切换为星夜靛');

  const projectResults = popupSandbox.getVisibleTabsFromState(Object.assign({}, localState, {
    query: '项目 A'
  }));
  assert.deepStrictEqual(Array.from(projectResults, (tab) => tab.id), []);

  await popupSandbox.loadCommandShortcuts();
  assert.strictEqual(popupChromeCalls.commandReads, 1);
  assert.strictEqual(popupElements.get('openShortcutText').textContent, 'Alt+Shift+L');
  assert.strictEqual(popupElements.get('organizeShortcutText').textContent, 'Alt+Shift+Y');
  assert.strictEqual(popupElements.get('managementOpenShortcutText').textContent, 'Alt+Shift+L');
  assert.strictEqual(popupElements.get('managementOrganizeShortcutText').textContent, 'Alt+Shift+Y');
  assert.strictEqual(
    popupElements.get('openShortcutHint').attributes['aria-label'],
    '打开弹窗快捷键：Alt+Shift+L'
  );

  let matchingShortcutPrevented = false;
  popupSandbox.handlePopupShortcutKeydown({
    key: 'L',
    altKey: true,
    ctrlKey: false,
    metaKey: false,
    shiftKey: true,
    preventDefault() {
      matchingShortcutPrevented = true;
    }
  });
  assert.strictEqual(matchingShortcutPrevented, true);
  assert.strictEqual(popupCloseCount, 1);

  popupSandbox.handlePopupShortcutKeydown({
    key: 'L',
    altKey: false,
    ctrlKey: true,
    metaKey: false,
    shiftKey: true,
    preventDefault() {
      throw new Error('错误组合键不应阻止默认行为');
    }
  });
  assert.strictEqual(popupCloseCount, 1);

  popupCommandList = [
    { name: '_execute_action', shortcut: '' },
    { name: 'organize-tabs', shortcut: '' }
  ];
  await popupSandbox.loadCommandShortcuts();
  assert.strictEqual(popupElements.get('openShortcutText').textContent, '未设置');
  assert.strictEqual(popupElements.get('organizeShortcutText').textContent, '未设置');

  await popupSandbox.openShortcutSettings();
  assert.strictEqual(popupChromeCalls.createdTabs.pop().url, 'chrome://extensions/shortcuts');

  popupSandbox.bindRecentlyClosedSessionEvents();
  assert.strictEqual(popupChromeCalls.sessionChangedListeners.length, 1);
  vm.runInContext(`
    state.recentlyClosedTabs = [{ id: 'closed-old' }];
    state.recentlyClosedTabsLoaded = true;
  `, popupSandbox);
  popupSandbox.resetRecentlyClosedTabsCache();
  assert.strictEqual(vm.runInContext('state.recentlyClosedTabs.length', popupSandbox), 0);
  assert.strictEqual(vm.runInContext('state.recentlyClosedTabsLoaded', popupSandbox), false);

  const originalPopupSendMessage = popupSandbox.chrome.runtime.sendMessage;
  const recentlyClosedRequests = [];
  popupSandbox.chrome.runtime.sendMessage = () => new Promise((resolve) => {
    recentlyClosedRequests.push(resolve);
  });
  vm.runInContext(`
    state.query = 'github';
    state.tabs = [];
    state.recentlyClosedTabs = [{
      id: 'closed-old',
      title: 'GitHub 旧关闭页面',
      url: 'https://github.com/acme/old',
      groupKey: 'github.com',
      groupTitle: 'github',
      resultType: 'recentlyClosed'
    }];
    state.recentlyClosedTabsLoaded = false;
    state.recentlyClosedTabsLoading = false;
    globalThis.recentlyClosedRenderLoadingStates = [];
    globalThis.originalRecentlyClosedRenderTabs = renderTabs;
    renderTabs = function () {
      recentlyClosedRenderLoadingStates.push(state.recentlyClosedTabsLoading);
      return originalRecentlyClosedRenderTabs();
    };
    renderTabs();
  `, popupSandbox);
  const staleRequest = popupSandbox.loadRecentlyClosedTabs();
  popupSandbox.invalidateRecentlyClosedTabs();
  assert.strictEqual(vm.runInContext('state.visibleTabs.length', popupSandbox), 0);
  assert.strictEqual(recentlyClosedRequests.length, 1);

  recentlyClosedRequests[0]({
    ok: true,
    payload: {
      recentlyClosedTabs: [{
        id: 'closed-stale',
        title: 'GitHub 过期响应',
        url: 'https://github.com/acme/stale',
        groupKey: 'github.com',
        groupTitle: 'github',
        resultType: 'recentlyClosed'
      }]
    }
  });
  await staleRequest;
  assert.strictEqual(recentlyClosedRequests.length, 2);
  assert.strictEqual(vm.runInContext('state.recentlyClosedTabsLoading', popupSandbox), true);

  recentlyClosedRequests[1]({
    ok: true,
    payload: {
      recentlyClosedTabs: [{
        id: 'closed-latest',
        title: 'GitHub 最新关闭页面',
        url: 'https://github.com/acme/latest',
        groupKey: 'github.com',
        groupTitle: 'github',
        resultType: 'recentlyClosed'
      }]
    }
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(vm.runInContext('state.recentlyClosedTabsLoading', popupSandbox), false);
  assert.deepStrictEqual(Array.from(vm.runInContext('state.visibleTabs', popupSandbox), (tab) => tab.id), ['closed-latest']);
  assert.strictEqual(Array.from(popupSandbox.recentlyClosedRenderLoadingStates).at(-1), false);
  assert.strictEqual(popupSandbox.recentlyClosedRenderLoadingStates.filter((loading) => loading).length, 1);
  vm.runInContext('renderTabs = originalRecentlyClosedRenderTabs;', popupSandbox);
  popupSandbox.chrome.runtime.sendMessage = originalPopupSendMessage;
}

assert.strictEqual(typeof popupSandbox.getVisibleTabsFromState, 'function');
assert.strictEqual(popupSandbox.getSearchResultGroupLabel({
  groupKey: 'google.com',
  groupTitle: 'google'
}), 'google.com');
assert.strictEqual(popupSandbox.getSearchResultGroupLabel({
  groupKey: 'custom:项目 A',
  groupTitle: '项目 A'
}), '项目 A');
assert.strictEqual(typeof popupSandbox.formatRecentAccessTime, 'function');
assert.strictEqual(popupSandbox.formatRecentAccessTime(Date.now()), '刚刚');
assert.strictEqual(typeof popupSandbox.getSortHelpText, 'function');
assert.ok(popupSandbox.getSortHelpText('项目').includes('搜索只匹配标签页标题和网址'));
assert.ok(popupSandbox.getSortHelpText('项目').includes('当前页在同分的已打开结果中排在其他页面之后'));
assert.ok(!popupSandbox.getSortHelpText('项目').includes('最近 1 分钟'));
assert.ok(popupSandbox.getSortHelpText('').includes('最近使用按页面最近激活时间排序'));
assert.strictEqual(popupSandbox.isCurrentPage({ active: true, isCurrentWindow: true }), true);
assert.strictEqual(popupSandbox.isCurrentPage({ active: true, isCurrentWindow: false }), false);
assert.strictEqual(popupSandbox.canCloseSearchResultTab({
  id: 1,
  active: true,
  isCurrentWindow: true
}), false);
assert.strictEqual(popupSandbox.canCloseSearchResultTab({
  id: 2,
  active: true,
  isCurrentWindow: false
}), true);
assert.strictEqual(popupSandbox.normalizeSearchText('  ＡＢＣ\t　Ｄ  '), 'abc d');
assert.strictEqual(popupSandbox.getSearchMatchScore({ title: 'ABC', url: '' }, 'ＡＢＣ'), 400);
assert.strictEqual(
  popupSandbox.getSearchMatchScore({ title: 'Alpha   Beta Guide', url: '' }, ' alpha　 beta '),
  300
);

const sameSearchFields = [
  {
    title: 'Alpha Guide',
    url: 'https://example.test/alpha',
    groupKey: 'example.test',
    groupTitle: '示例',
    shortGroupTitle: 'example'
  },
  {
    title: 'Alpha Guide',
    url: 'https://example.test/alpha',
    groupKey: 'custom:项目 A',
    groupTitle: '项目 A',
    shortGroupTitle: '项目'
  }
];
for (const query of ['alpha', 'example.test', '项目 A', 'custom']) {
  assert.strictEqual(
    popupSandbox.getSearchMatchScore(sameSearchFields[0], query),
    popupSandbox.getSearchMatchScore(sameSearchFields[1], query)
  );
}
assert.strictEqual(popupSandbox.getSearchMatchScore({
  title: '普通页面',
  url: 'https://example.test/home',
  groupKey: 'custom:项目 A',
  groupTitle: '项目 A',
  shortGroupTitle: '项目'
}, '项目 A'), 0);
assert.strictEqual(popupSandbox.getSearchMatchScore({
  title: '普通页面',
  url: 'https://example.test/home',
  groupKey: 'custom:项目 A',
  groupTitle: '项目 A',
  shortGroupTitle: '项目'
}, 'custom'), 0);
assert.strictEqual(popupSandbox.getSearchMatchScore({
  title: '代码仓库',
  url: 'https://github.com/acme/tabgod',
  groupKey: 'custom:项目 A',
  groupTitle: '项目 A'
}, 'github.com'), 100);

const singleSearchScoreCases = [
  ['标题完全匹配', { title: 'Alpha', url: 'https://example.test' }, 'alpha', 400],
  ['标题连续包含', { title: 'Alpha Guide', url: 'https://example.test' }, 'alpha', 300],
  ['网址连续包含', { title: '普通页面', url: 'https://example.test/alpha' }, 'alpha', 100],
  ['标题三字符子序列', { title: 'GitHub Pull Requests', url: 'https://example.test/item' }, 'gpr', 60],
  ['网址三字符子序列', { title: '普通页面', url: 'https://google.com' }, 'ggl', 40],
  ['标题两字符子序列', { title: 'GitHub Pull Requests', url: 'https://example.test/item' }, 'gh', 0],
  ['标题词首两字符', { title: 'GitHub Pull Requests', url: 'https://example.test/item' }, 'pr', 0],
  ['网址两字符子序列', { title: '普通页面', url: 'https://google.com' }, 'hg', 0]
];
for (const [name, tab, query, expectedScore] of singleSearchScoreCases) {
  assert.strictEqual(popupSandbox.getSearchMatchScore(tab, query), expectedScore, name);
}
const weakTitleTab = { title: 'GitHub Pull Requests', url: 'https://example.test/item' };
const strongerUrlTab = { title: weakTitleTab.title, url: 'https://example.test/gpr' };
assert.strictEqual(popupSandbox.getSearchMatchScore(weakTitleTab, 'gpr'), 60);
assert.strictEqual(popupSandbox.getSearchMatchScore(strongerUrlTab, 'gpr'), 100);

const multiSearchScoreCases = [
  ['两个标题词', { title: 'Alpha guide for Beta', url: 'https://example.test' }, 'alpha beta', 280],
  ['标题完整短语', { title: 'Alpha Beta Guide', url: 'https://example.test' }, 'alpha beta', 300],
  ['标题完全相等', { title: 'Alpha Beta', url: 'https://example.test' }, 'alpha beta', 400],
  ['标题词加网址词', { title: 'Alpha Guide', url: 'https://example.test/beta' }, 'alpha beta', 230],
  ['标题词加标题子序列', { title: 'Alpha GitHub Pull Requests', url: 'https://example.test' }, 'alpha gpr', 220],
  ['两个网址词', { title: '普通页面', url: 'https://alpha.example.test/path/beta' }, 'alpha beta', 180],
  ['两个标题子序列', { title: 'GitHub Pull Requests Colorful Xylophone Zebra', url: 'https://example.test' }, 'gpr cxz', 160],
  ['标题与网址子序列', { title: 'GitHub Pull Requests', url: 'https://google.com' }, 'gpr ggl', 150],
  ['两个网址子序列', { title: '普通页面', url: 'https://google.test/microsoft' }, 'ggl mct', 140],
  ['三个混合关键词', { title: 'Alpha GitHub Pull Requests', url: 'https://example.test/beta' }, 'alpha beta gpr', 207],
  ['缺少一个关键词', { title: 'Alpha Guide', url: 'https://example.test' }, 'alpha beta', 0]
];
for (const [name, tab, query, expectedScore] of multiSearchScoreCases) {
  assert.strictEqual(popupSandbox.getSearchMatchScore(tab, query), expectedScore, name);
}

const originalSubsequenceMatch = popupSandbox.isSubsequenceMatch;
let weakMatchCalls = 0;
popupSandbox.isSubsequenceMatch = (...args) => {
  weakMatchCalls += 1;
  return originalSubsequenceMatch(...args);
};
const reports = Array.from({ length: 500 }, (_, index) => ({
  id: index, title: index === 0 ? 'Report' : `Report ${index}`, url: 'https://example.test/'
}));
const visibleReports = popupSandbox.getVisibleTabsFromState({ query: 'report', tabs: reports });
popupSandbox.isSubsequenceMatch = originalSubsequenceMatch;
assert.strictEqual(visibleReports.length, 100);
assert.strictEqual(visibleReports[0].id, 0);
assert.strictEqual(weakMatchCalls, 0);

assert.ok(!popupStructureJsContent.includes('function getSearchWords'));
assert.ok(!popupStructureJsContent.includes('function buildAcronymText'));
assert.ok(!popupStructureJsContent.includes('function getTabSearchText'));
assert.ok(!popupStructureJsContent.includes('function getRecentMatchScore'));
assert.ok(!popupStructureJsContent.includes('rankingScore'));

vm.runInContext(`
  globalThis.searchDateNowCalls = 0;
  globalThis.originalSearchDate = Date;
  Date = class SearchDateProbe extends originalSearchDate {
    static now() {
      searchDateNowCalls += 1;
      return 1;
    }
  };
`, popupSandbox);
try {
  popupSandbox.getVisibleTabsFromState({
    query: 'alpha',
    tabs: [
      { id: 'date-a', title: 'Alpha', url: '', lastAccessedAt: 1 },
      { id: 'date-b', title: 'Alpha', url: '', lastAccessedAt: 2 }
    ],
    recentlyClosedTabs: []
  });
  assert.strictEqual(popupSandbox.searchDateNowCalls, 0);
} finally {
  vm.runInContext('Date = originalSearchDate;', popupSandbox);
}

vm.runInContext(`
  globalThis.searchNormalizeCallCount = 0;
  globalThis.searchFieldCallCounts = new Map();
  globalThis.originalNormalizeSearchText = normalizeSearchText;
  globalThis.originalSearchFieldParts = getSearchFieldParts;
  normalizeSearchText = function (value) {
    searchNormalizeCallCount += 1;
    return originalNormalizeSearchText(value);
  };
  getSearchFieldParts = function (tab) {
    const key = String(tab.id);
    searchFieldCallCounts.set(key, (searchFieldCallCounts.get(key) || 0) + 1);
    return originalSearchFieldParts(tab);
  };
`, popupSandbox);
popupSandbox.getVisibleTabsFromState({
  query: 'alpha',
  tabs: [
    { id: 11, title: 'Alpha', url: 'https://example.test/1', active: true, isCurrentWindow: true },
    { id: 12, title: 'Alpha Guide', url: 'https://example.test/2' },
    { id: 13, title: '普通页面', url: 'https://example.test/alpha' }
  ],
  recentlyClosedTabs: [{
    id: 'closed-alpha',
    title: 'Alpha 已关闭页面',
    url: 'https://example.test/closed',
    closedAt: 1,
    resultType: 'recentlyClosed'
  }]
});
assert.strictEqual(popupSandbox.searchNormalizeCallCount, 9);
assert.strictEqual(popupSandbox.searchFieldCallCounts.size, 4);
assert.ok(Array.from(popupSandbox.searchFieldCallCounts.values()).every((count) => count === 1));
assert.strictEqual(popupSandbox.searchFieldCallCounts.get('11'), 1);
vm.runInContext(`
  normalizeSearchText = originalNormalizeSearchText;
  getSearchFieldParts = originalSearchFieldParts;
`, popupSandbox);

const navigationItems = Array.from({ length: 3 }, () => ({
  classList: { add() {}, remove() {} },
  scrollIntoView() {}
}));
const searchResultList = popupSandbox.document.getElementById('searchResultList');
const originalResultQuerySelectorAll = searchResultList.querySelectorAll;
searchResultList.querySelectorAll = () => navigationItems;
vm.runInContext(`
  state.visibleTabs = [{ id: 11 }, { id: 12 }, { id: 13 }];
  state.selectedIndex = 0;
  globalThis.navigationSearchCount = 0;
  globalThis.navigationRenderCount = 0;
  globalThis.originalVisibleTabsForNavigation = getVisibleTabsFromState;
  globalThis.originalRenderTabsForNavigation = renderTabs;
  getVisibleTabsFromState = function () {
    navigationSearchCount += 1;
    return originalVisibleTabsForNavigation.apply(this, arguments);
  };
  renderTabs = function () {
    navigationRenderCount += 1;
  };
`, popupSandbox);
popupSandbox.handleSearchKeydown({ key: 'ArrowDown', preventDefault() {} });
popupSandbox.handleSearchKeydown({ key: 'ArrowUp', preventDefault() {} });
assert.strictEqual(popupSandbox.navigationSearchCount, 0);
assert.strictEqual(popupSandbox.navigationRenderCount, 0);
assert.strictEqual(vm.runInContext('state.selectedIndex', popupSandbox), 0);
vm.runInContext(`
  getVisibleTabsFromState = originalVisibleTabsForNavigation;
  renderTabs = originalRenderTabsForNavigation;
`, popupSandbox);
searchResultList.querySelectorAll = originalResultQuerySelectorAll;
const visibleRecentTabs = popupSandbox.getVisibleTabsFromState({
  query: '',
  tabs: [
    { id: 3, title: '当前页面', active: true, isCurrentWindow: true, lastAccessedAt: 5, index: 0 },
    { id: 4, title: '最近页面', active: false, isCurrentWindow: false, lastAccessedAt: 10, index: 1 }
  ]
});
assert.deepStrictEqual(Array.from(visibleRecentTabs, (tab) => tab.id), [4]);

function getSearchResultIds(query, tabs, recentlyClosedTabs = []) {
  return Array.from(popupSandbox.getVisibleTabsFromState({ query, tabs, recentlyClosedTabs }), (tab) => tab.id);
}

assert.deepStrictEqual(getSearchResultIds('gpr', [
  { id: 'exact', title: 'GPR', url: 'https://example.test', lastAccessedAt: 1 },
  { id: 'contains', title: 'GPR Guide', url: 'https://example.test', lastAccessedAt: 2 },
  { id: 'url', title: '普通页面', url: 'https://example.test/gpr', lastAccessedAt: 3 },
  { id: 'weak', title: 'GitHub Pull Requests', url: 'https://example.test', lastAccessedAt: 4 }
]), ['exact', 'contains', 'url', 'weak']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'current-exact', title: 'Alpha', url: '', active: true, isCurrentWindow: true, lastAccessedAt: 1 },
  { id: 'other-contains', title: 'Alpha Guide', url: '', active: false, isCurrentWindow: true, lastAccessedAt: 999 }
]), ['current-exact', 'other-contains']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'current', title: 'Alpha', url: '', active: true, isCurrentWindow: true, lastAccessedAt: 999 },
  { id: 'other', title: 'Alpha', url: '', active: false, isCurrentWindow: true, lastAccessedAt: 1 }
]), ['other', 'current']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'current', title: 'Alpha', url: '', active: true, isCurrentWindow: true, lastAccessedAt: 1 }
], [
  { id: 'closed', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 999 }
]), ['current', 'closed']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'current', title: 'Alpha Guide', url: '', active: true, isCurrentWindow: true, lastAccessedAt: 999 }
], [
  { id: 'closed', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 1 }
]), ['closed', 'current']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'other-window-active', title: 'Alpha', url: '', active: true, isCurrentWindow: false, lastAccessedAt: 200 },
  { id: 'current-window-other', title: 'Alpha', url: '', active: false, isCurrentWindow: true, lastAccessedAt: 100 }
]), ['other-window-active', 'current-window-other']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'open', title: 'Alpha', url: '', lastAccessedAt: 1 }
], [
  { id: 'closed', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 999 }
]), ['open', 'closed']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'open', title: 'Alpha Guide', url: '', lastAccessedAt: 999 }
], [
  { id: 'closed', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 1 }
]), ['closed', 'open']);
assert.deepStrictEqual(getSearchResultIds('alpha', [], [
  { id: 'closed-old', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 100, lastAccessedAt: 999 },
  { id: 'closed-new', title: 'Alpha', url: '', resultType: 'recentlyClosed', closedAt: 200, lastAccessedAt: 1 }
]), ['closed-new', 'closed-old']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'open-old', title: 'Alpha', url: '', lastAccessedAt: 100 },
  { id: 'open-new', title: 'Alpha', url: '', lastAccessedAt: 200 }
]), ['open-new', 'open-old']);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 20, title: 'Alpha', url: '', isCurrentWindow: false, index: 0, lastAccessedAt: 100 },
  { id: 30, title: 'Alpha', url: '', isCurrentWindow: true, index: 2, lastAccessedAt: 100 },
  { id: 11, title: 'Alpha', url: '', isCurrentWindow: true, index: 1, lastAccessedAt: 100 },
  { id: 10, title: 'Alpha', url: '', isCurrentWindow: true, index: 1, lastAccessedAt: 100 }
]), [10, 11, 30, 20]);
assert.deepStrictEqual(getSearchResultIds('alpha', [
  { id: 'missing', title: 'Alpha', url: '', index: 0 },
  { id: 'negative', title: 'Alpha', url: '', index: 1, lastAccessedAt: -1 },
  { id: 'nan', title: 'Alpha', url: '', index: 2, lastAccessedAt: Number.NaN },
  { id: 'infinity', title: 'Alpha', url: '', index: 3, lastAccessedAt: Number.POSITIVE_INFINITY }
]), ['missing', 'negative', 'nan', 'infinity']);
const duplicateUrlResults = popupSandbox.getVisibleTabsFromState({
  query: 'alpha',
  tabs: [{ id: 'open', title: 'Alpha', url: 'https://example.test/same', lastAccessedAt: 1 }],
  recentlyClosedTabs: [{
    id: 'closed',
    title: 'Alpha',
    url: 'https://example.test/same',
    resultType: 'recentlyClosed',
    closedAt: 2
  }]
});
assert.deepStrictEqual(Array.from(duplicateUrlResults, (tab) => tab.id), ['open']);

const originalPopupCreateElement = popupSandbox.document.createElement;
const originalSearchResultAppendChild = searchResultList.appendChild;
const originalSearchResultQuerySelector = searchResultList.querySelector;
const renderedPopupElements = [];
searchResultList.children = [];
searchResultList.appendChild = (element) => searchResultList.children.push(element);
searchResultList.querySelector = () => null;
popupSandbox.document.createElement = (tagName) => {
  const element = createPopupTestElement();
  element.tagName = tagName;
  element.children = [];
  element.listeners = {};
  element.appendChild = (child) => element.children.push(child);
  element.addEventListener = (type, listener) => {
    element.listeners[type] = listener;
  };
  renderedPopupElements.push(element);
  return element;
};
const closedRenderTime = Date.now();
vm.runInContext(`
  state.query = 'alpha';
  state.tabs = [{
    id: 41,
    title: 'Alpha',
    url: 'https://example.test/current',
    groupKey: 'example.test',
    active: true,
    isCurrentWindow: true,
    lastAccessedAt: 1,
    index: 0
  }, {
    id: 42,
    title: 'Alpha Guide',
    url: 'https://example.test/other',
    groupKey: 'example.test',
    active: false,
    pinned: false,
    audible: false,
    isCurrentWindow: true,
    lastAccessedAt: 2,
    index: 1
  }];
  state.recentlyClosedTabs = [{
    id: 'closed-render',
    sessionId: 'closed-render-session',
    title: 'Alpha Guide',
    url: 'https://example.test/closed',
    groupKey: 'example.test',
    resultType: 'recentlyClosed',
    windowLabel: '最近关闭标签',
    closedAt: ${closedRenderTime},
    lastAccessedAt: 1,
    index: 0
  }];
  renderTabs();
`, popupSandbox);
const renderedOpenButtons = renderedPopupElements.filter((element) => element.className === 'quick-result-open-button');
const renderedCloseButtons = renderedPopupElements.filter((element) => element.className.includes('quick-result-close-button'));
const currentPageOpenButton = renderedOpenButtons.find((element) => element.innerHTML.includes('当前页'));
const recentlyClosedOpenButton = renderedOpenButtons.find((element) => element.innerHTML.includes('最近关闭标签'));
assert.strictEqual(renderedOpenButtons.length, 3);
assert.strictEqual(renderedCloseButtons.length, 1);
assert.strictEqual(renderedCloseButtons[0].textContent, '×');
assert.strictEqual(typeof renderedCloseButtons[0].listeners.click, 'function');
assert.ok(currentPageOpenButton);
assert.ok(recentlyClosedOpenButton.innerHTML.includes('最近关闭标签 · 刚刚'));
assert.ok(!recentlyClosedOpenButton.innerHTML.includes('更早'));
popupSandbox.document.createElement = originalPopupCreateElement;
searchResultList.appendChild = originalSearchResultAppendChild;
searchResultList.querySelector = originalSearchResultQuerySelector;

async function assertPopupSearchInteractionContract() {
  const quickStatus = popupSandbox.document.getElementById('quickStatusText');
  const originalQuickStatusText = quickStatus.textContent;

  vm.runInContext(`
    globalThis.searchInteractionActions = [];
    globalThis.searchInteractionMessages = [];
    globalThis.searchInteractionLoads = 0;
    globalThis.searchInteractionStatuses = [];
    globalThis.originalSearchInteractionRunAction = runAction;
    globalThis.originalSearchInteractionSendMessage = sendMessage;
    globalThis.originalSearchInteractionLoadState = loadState;
    globalThis.originalSearchInteractionSetStatus = setStatus;
    runAction = async function (action, payload) {
      searchInteractionActions.push({ action, payload });
      return null;
    };
    sendMessage = async function (action, payload) {
      searchInteractionMessages.push({ action, payload });
      return {};
    };
    loadState = async function () {
      searchInteractionLoads += 1;
    };
    setStatus = function (message) {
      searchInteractionStatuses.push(message);
    };
    state.visibleTabs = [{ id: 41, active: true, isCurrentWindow: true }];
    state.selectedIndex = 0;
  `, popupSandbox);

  try {
    quickStatus.textContent = '等待鼠标响应';
    await currentPageOpenButton.listeners.click();
    assert.strictEqual(quickStatus.textContent, '已在当前页');
    quickStatus.textContent = '等待键盘响应';
    popupSandbox.handleSearchKeydown({ key: 'Enter', preventDefault() {} });
    await new Promise((resolve) => setImmediate(resolve));
    assert.strictEqual(quickStatus.textContent, '已在当前页');
    assert.deepStrictEqual(Array.from(popupSandbox.searchInteractionStatuses), ['已在当前页', '已在当前页']);
    assert.strictEqual(popupSandbox.searchInteractionActions.length, 0);
    assert.strictEqual(popupSandbox.searchInteractionMessages.length, 0);
    assert.strictEqual(popupSandbox.searchInteractionLoads, 0);

    await popupSandbox.openSearchResult({ id: 42, active: true, isCurrentWindow: false });
    await popupSandbox.openSearchResult({ id: 43, active: false, isCurrentWindow: true });
    await popupSandbox.openSearchResult({
      id: 'closed-interaction',
      resultType: 'recentlyClosed',
      sessionId: 'closed-interaction-session'
    });
    assert.deepStrictEqual(Array.from(popupSandbox.searchInteractionActions, (call) => call.action), [
      'activate-tab',
      'activate-tab',
      'restore-closed-session'
    ]);
  } finally {
    vm.runInContext(`
      runAction = originalSearchInteractionRunAction;
      sendMessage = originalSearchInteractionSendMessage;
      loadState = originalSearchInteractionLoadState;
      setStatus = originalSearchInteractionSetStatus;
      state.query = '';
      state.tabs = [];
      state.recentlyClosedTabs = [];
      state.visibleTabs = [];
      state.selectedIndex = 0;
    `, popupSandbox);
    quickStatus.textContent = originalQuickStatusText;
  }
}

assert.strictEqual(typeof popupSandbox.formatGroupRuleThresholdText, 'function');
const summaryCondition = (value) => ({ type: 'condition', field: 'title', operator: 'contains', value });
const summaryGroup = (logic, ...children) => ({ type: 'group', logic, children });
const [conditionA, conditionB, conditionC] = ['A', 'B', 'C'].map(summaryCondition);
assert.strictEqual(popupSandbox.formatConditionTreeSummary(summaryGroup('and', conditionA, summaryGroup('or', conditionB, conditionC))),
  '标题包含 A 且 （标题包含 B 或 标题包含 C）');
assert.strictEqual(popupSandbox.formatConditionTreeSummary(summaryGroup('or', summaryGroup('and', conditionA, conditionB), conditionC)),
  '（标题包含 A 且 标题包含 B） 或 标题包含 C');
assert.strictEqual(popupSandbox.formatConditionTreeSummary(summaryGroup('and', conditionA, summaryGroup('and', conditionB, conditionC))),
  '标题包含 A 且 标题包含 B 且 标题包含 C');
assert.strictEqual(popupSandbox.formatConditionTreeSummary(summaryGroup('and', summaryGroup('or', conditionA, conditionB))),
  '标题包含 A 或 标题包含 B');
assert.strictEqual(popupSandbox.formatGroupRuleThresholdText(null, 2), '使用全局阈值：至少 2 个标签');
assert.strictEqual(popupSandbox.formatGroupRuleThresholdText(1, 2), '规则阈值：至少 1 个标签');
assert.strictEqual(typeof popupSandbox.createDefaultGroupRuleDraft, 'function');
assert.strictEqual(popupSandbox.createDefaultGroupRuleDraft().enabled, true);
assert.strictEqual(popupSandbox.createDefaultGroupRuleDraft().conditionTree.type, 'group');
assert.strictEqual(popupSandbox.createDefaultGroupRuleDraft().conditionTree.logic, 'and');
assert.strictEqual(popupSandbox.createDefaultGroupRuleDraft().conditionTree.children[0].type, 'condition');
assert.strictEqual(typeof popupSandbox.moveGroupRuleWithoutReload, 'function');
assert.strictEqual(typeof popupSandbox.applyGroupRuleMutationWithoutReload, 'function');
const popupJsContent = fs.readFileSync(popupPath, 'utf8');
assert.ok(!popupJsContent.includes('请在高级管理中确认'));
assert.ok(popupJsContent.includes('function focusDuplicateReviewPanel()'));
assert.ok(popupJsContent.includes('focusDuplicateReviewPanel();'));
assert.ok(popupJsContent.includes('keepDuplicateReviewFocus'));
assert.ok(popupJsContent.includes('await loadState({ keepStatus: true, keepDuplicateReviewFocus: true });'));
assert.ok(popupJsContent.includes('const DUPLICATE_REVIEW_SCROLL_OPTIONS = { block: \'start\', inline: \'nearest\' };'));
assert.ok(popupJsContent.includes('section.scrollIntoView(DUPLICATE_REVIEW_SCROLL_OPTIONS);'));
assert.ok(popupJsContent.includes('move-priority-group'));
assert.ok(popupJsContent.includes('group-order-button'));
assert.ok(!popupJsContent.includes('popupPerformance'));
assert.ok(!popupJsContent.includes('performanceDiagnostics'));
assert.ok(!groupingContent.includes('__tabgodPopupGroupingPerformance'));

const popupHtml = fs.readFileSync(path.join(rootDir, 'popup.html'), 'utf8');
const popupCssContent = fs.readFileSync(path.join(rootDir, 'popup.css'), 'utf8');
const readmeContent = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
const usageSvgContent = fs.readFileSync(path.join(rootDir, 'assets/插件使用页面标注.svg'), 'utf8');

// 弹窗和说明文档必须同时展示核心中文文案，避免入口与使用说明脱节。
assert.ok(popupHtml.includes('智能去重'));
assert.ok(popupHtml.includes('minTabsPerGroupInput'));
assert.ok(popupHtml.includes('分组阈值'));
assert.ok(popupHtml.includes('标签之神'));
assert.ok(popupHtml.includes('整理当前窗口'));
assert.ok(popupHtml.includes('moreToolsButton'));
assert.ok(popupHtml.includes('moreToolsSection'));
assert.ok(popupHtml.includes('打开弹窗'));
assert.ok(popupHtml.includes('openShortcutHint'));
assert.ok(popupHtml.includes('openShortcutText'));
assert.ok(!/<span[^>]*id="openShortcutHint"[^>]*>[\s\S]*?<span>打开<\/span>[\s\S]*?<\/span>/.test(popupHtml));
assert.ok(popupHtml.includes('organizeShortcutHint'));
assert.ok(popupHtml.includes('organizeShortcutText'));
assert.ok(!popupHtml.includes('⌘⇧L'));
assert.ok(!popupHtml.includes('Ctrl Shift Y'));
assert.ok(popupHtml.includes('不会直接关闭'));
assert.ok(popupHtml.includes('groupRuleList'));
assert.ok(popupHtml.includes('groupRuleForm'));
assert.ok(popupHtml.includes('groupRuleFormStatus'));
assert.ok(popupHtml.includes('新增分组规则'));
assert.ok(popupHtml.includes('留空使用全局阈值'));
assert.ok(popupHtml.includes('当前全局'));
assert.ok(popupHtml.includes('启用此规则'));
assert.ok(!popupHtml.includes('保存后参与整理规则'));
assert.ok(popupHtml.includes('addRuleGroupButton'));
assert.ok(popupHtml.includes('条件组'));
assert.ok(popupHtml.includes('满足全部'));
assert.ok(popupHtml.includes('满足任一'));
assert.ok(popupHtml.includes('searchInput'));
assert.ok(popupHtml.includes('searchResultList'));
assert.ok(popupHtml.includes('sortHelpButton'));
assert.ok(popupHtml.includes('搜索标签页'));
assert.ok(popupHtml.includes('placeholder="输入标题或网址"'));
assert.ok(/\.popup-title-row\s*{[^}]*justify-content:\s*flex-start/.test(popupCssContent));
assert.ok(!popupHtml.includes('placeholder="输入标题、网址或分组名"'));
assert.ok(popupHtml.includes('快速切换结果'));
assert.ok(popupHtml.includes('最近使用'));
assert.ok(popupCssContent.includes('.quick-result-list'));
assert.ok(popupCssContent.includes('.quick-result-item'));
assert.ok(popupCssContent.includes('.group-rule-form'));
assert.ok(popupCssContent.includes('.condition-row'));
assert.ok(popupCssContent.includes('.condition-group'));
assert.ok(popupCssContent.includes('.condition-group-child'));
assert.ok(popupCssContent.includes('.group-rule-item'));
assert.ok(popupCssContent.includes('.rule-form-status.is-error'));
assert.ok(readmeContent.includes('一键理顺满屏标签'));
assert.ok(readmeContent.includes('快速找回页面'));
assert.ok(readmeContent.includes('分组规则是插件的核心能力'));
assert.ok(readmeContent.includes('自定义分组规则'));
assert.ok(readmeContent.includes('规则阈值'));
assert.ok(readmeContent.includes('留空使用全局阈值'));
assert.ok(readmeContent.includes('条件组'));
assert.ok(readmeContent.includes('满足全部'));
assert.ok(readmeContent.includes('满足任一'));
assert.ok(readmeContent.includes('多个域名'));
assert.ok(readmeContent.includes('点击“整理当前窗口”'));
assert.ok(readmeContent.includes('搜索框会自动聚焦'));
assert.ok(readmeContent.includes('最近使用的已打开页面'));
assert.ok(readmeContent.includes('普通非连续 ASCII 匹配至少需要三个字符'));
assert.ok(readmeContent.includes('当前页排在其他已打开页面之后'));
assert.ok(readmeContent.includes('关闭时间只用于同分排序'));
assert.ok(!readmeContent.includes('英文标题、分组名和网址片段的首字母缩写'));
assert.ok(usageSvgContent.includes('一键整理当前窗口'));
assert.ok(usageSvgContent.includes('搜索已打开标签'));
assert.ok(usageSvgContent.includes('输入标题或网址'));
assert.ok(usageSvgContent.includes('仅匹配标签页标题和网址'));
assert.ok(!usageSvgContent.includes('标题、网址、主域名和自定义分组名'));
assert.ok(usageSvgContent.includes('最近使用与键盘选择'));
assert.ok(usageSvgContent.includes('分组规则是核心能力'));
assert.ok(usageSvgContent.includes('满足全部或满足任一'));
assert.deepStrictEqual(Object.keys(manifest.commands), ['_execute_action', 'organize-tabs']);
for (const content of [popupHtml, popupJsContent, popupCssContent, backgroundContent, groupingContent, readmeContent, usageSvgContent]) {
  assert.ok(!/工作集|workspace|pendingCleanup|maxSessionCount|save-session|close-saved-tabs/i.test(content));
}


async function assertSearchSelectionStabilityContract() {
  const elements = new Map();
  const timers = [];
  const openedIds = [];
  let resolveClosedResults;
  const document = {
    activeElement: null,
    addEventListener() {},
    querySelectorAll() { return []; },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement());
      return elements.get(id);
    },
    createElement
  };

  // 只模拟结果列表实际用到的焦点、父子关系和事件，验证重建 DOM 后仍能连续键盘操作。
  function createElement() {
    const element = createPopupTestElement();
    element.children = [];
    element.listeners = {};
    element.className = '';
    const hasClass = (name) => element.className.split(' ').includes(name);
    element.classList = {
      add(name) { if (!hasClass(name)) element.className += ` ${name}`; },
      remove(name) { element.className = element.className.split(' ').filter((value) => value !== name).join(' '); },
      toggle(name, enabled) { this[enabled ? 'add' : 'remove'](name); }
    };
    Object.defineProperty(element, 'innerHTML', {
      get() { return this.html || ''; },
      set(value) { this.html = value; this.children = []; }
    });
    element.addEventListener = (type, listener) => { element.listeners[type] = listener; };
    element.appendChild = (child) => { child.parentElement = element; element.children.push(child); };
    element.contains = (target) => target === element || element.children.some((child) => child.contains(target));
    element.closest = (selector) => hasClass(selector.slice(1))
      ? element
      : element.parentElement ? element.parentElement.closest(selector) : null;
    element.querySelectorAll = (selector) => {
      const [ancestor, descendant] = selector.split(' ');
      const matches = [];
      for (const child of element.children) {
        if (ancestor.slice(1).split('.').every((name) => child.className.split(' ').includes(name))) {
          matches.push(...(descendant ? child.querySelectorAll(descendant) : [child]));
        }
        matches.push(...child.querySelectorAll(selector));
      }
      return matches;
    };
    element.querySelector = (selector) => element.querySelectorAll(selector)[0] || null;
    element.focus = () => {
      document.activeElement = element;
      const list = elements.get('searchResultList');
      if (list && list.contains(element) && list.listeners.focusin) {
        list.listeners.focusin({ target: element });
      }
    };
    return element;
  }

  const sandbox = {
    URL, document,
    window: { setTimeout(callback) { timers.push(callback); } },
    chrome: { runtime: { sendMessage: () => new Promise((resolve) => { resolveClosedResults = resolve; }) } }
  };
  vm.createContext(sandbox);
  vm.runInContext(groupingContent, sandbox);
  vm.runInContext(fs.readFileSync(popupPath, 'utf8'), sandbox);
  sandbox.recordOpenedResult = (result) => openedIds.push(result.id);
  vm.runInContext(`
    openSearchResult = recordOpenedResult;
    bindEvents();
    state.query = 'alpha';
    state.tabs = [
      { id: 1, title: 'Alpha Guide', url: 'https://example.test/one', lastAccessedAt: 30 },
      { id: 2, title: 'Alpha Notes', url: 'https://example.test/two', lastAccessedAt: 20 },
      { id: 3, title: 'Alpha Help', url: 'https://example.test/three', lastAccessedAt: 10 }
    ];
    renderTabs();
  `, sandbox);
  const selectedId = () => vm.runInContext('state.visibleTabs[state.selectedIndex]?.id', sandbox);
  const press = (key, extra = {}) => sandbox.handleSearchKeydown({ key, preventDefault() {}, ...extra });
  const list = document.getElementById('searchResultList');
  const searchInput = document.getElementById('searchInput');
  press('ArrowDown');
  assert.strictEqual(selectedId(), 2);
  const firstRow = list.children[0];
  searchInput.listeners.input({ target: { value: 'Alpha ' } });
  assert.strictEqual(list.children[0], firstRow);
  assert.strictEqual(selectedId(), 2);

  for (const key of ['Enter', 'ArrowDown', 'ArrowUp']) {
    press(key, { isComposing: true, preventDefault() { assert.fail('选字操作不应被阻止'); } });
  }
  assert.strictEqual(selectedId(), 2);
  assert.deepStrictEqual(openedIds, []);

  const historyRow = {
    id: 'closed-alpha', resultType: 'recentlyClosed', sessionId: 'alpha-session',
    title: 'Alpha', url: 'https://example.test/closed'
  };
  const pendingClosed = sandbox.loadRecentlyClosedTabs();
  resolveClosedResults({ ok: true, payload: { recentlyClosedTabs: [historyRow] } });
  await pendingClosed;
  assert.strictEqual(vm.runInContext('state.visibleTabs[0].id', sandbox), 'closed-alpha');
  assert.strictEqual(selectedId(), 2, '关闭记录补入后应保留用户选择');
  press('Enter');
  assert.deepStrictEqual(openedIds, [2]);

  sandbox.selectSearchResult(0, true);
  sandbox.invalidateRecentlyClosedTabs();
  assert.strictEqual(selectedId(), undefined);
  assert.strictEqual(document.activeElement, list);
  press('Enter');
  assert.deepStrictEqual(openedIds, [2], '刷新期间不能回车打开别的页面');
  const interimRows = Array.from(list.children);
  searchInput.listeners.input({ target: { value: ' ＡLPHA  ' } });
  assert.ok(interimRows.every((row, i) => row === list.children[i]));
  resolveClosedResults({ ok: true, payload: { recentlyClosedTabs: [historyRow] } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(selectedId(), historyRow.id);
  assert.strictEqual(document.activeElement.parentElement.dataset.tabId, historyRow.id);
  press('Enter');
  assert.deepStrictEqual(openedIds, [2, historyRow.id]);

  sandbox.invalidateRecentlyClosedTabs();
  resolveClosedResults({ ok: false, error: '无法读取历史记录' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(selectedId(), undefined);
  assert.match(document.getElementById('statusText').textContent, /暂时无法读取最近关闭记录/);
  press('Enter');
  assert.deepStrictEqual(openedIds, [2, historyRow.id], '读取失败不能把回车目标换成相邻项');

  sandbox.invalidateRecentlyClosedTabs();
  resolveClosedResults({ ok: true, payload: { recentlyClosedTabs: [] } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(selectedId(), 1, '目标会话过期后选择相邻项');
  vm.runInContext('state.recentlyClosedTabsLoaded = false;', sandbox);
  const nextClosed = sandbox.loadRecentlyClosedTabs();
  resolveClosedResults({ ok: true, payload: { recentlyClosedTabs: [historyRow] } });
  await nextClosed;
  sandbox.selectSearchResult(0, false);
  sandbox.invalidateRecentlyClosedTabs();
  press('ArrowDown');
  assert.strictEqual(selectedId(), 1);
  resolveClosedResults({ ok: true, payload: { recentlyClosedTabs: [historyRow] } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(selectedId(), 1, '刷新时另选的页面应优先');
  sandbox.selectSearchResult(2, true);

  // 聚焦关闭按钮后补入其他窗口页面，重建列表也应恢复同一页面的关闭按钮焦点。
  list.querySelector('.is-selected .quick-result-close-button').focus();
  const previousFocusedButton = document.activeElement;
  sandbox.chrome.tabs = { query: async () => [
    { id: 4, title: 'Alpha', url: 'https://other.test/alpha', windowId: 2, lastAccessed: 40 },
    { id: 1, title: 'Alpha Guide', url: 'https://example.test/one', windowId: 1, lastAccessed: 30 },
    { id: 2, title: 'Alpha Notes', url: 'https://example.test/two', windowId: 1, lastAccessed: 20 },
    { id: 3, title: 'Alpha Help', url: 'https://example.test/three', windowId: 1, lastAccessed: 10 }
  ] };
  sandbox.loadAllTabsAfterInitialRender(vm.runInContext('state.loadVersion', sandbox));
  await timers.shift()();
  assert.strictEqual(selectedId(), 2, '其他窗口补入后应保留用户选择');
  assert.notStrictEqual(document.activeElement, previousFocusedButton);
  assert.strictEqual(document.activeElement, list.querySelector('.is-selected .quick-result-close-button'));
  assert.strictEqual(document.activeElement.parentElement.dataset.tabId, '2');

  vm.runInContext('state.tabs.find((tab) => tab.id === 2).audible = true; renderTabs();', sandbox);
  assert.strictEqual(document.activeElement, list.querySelector('.is-selected .quick-result-open-button'));
  assert.strictEqual(document.activeElement.parentElement.dataset.tabId, '2');

  // 用户用 Tab 聚焦另一项后，异步排序仍应以该项为目标。
  list.children[0].children[0].focus();
  assert.strictEqual(list.querySelectorAll('.is-selected').length, 1);
  assert.strictEqual(list.querySelector('.is-selected').dataset.tabId, '4');
  vm.runInContext('state.recentlyClosedTabs = []; renderTabs();', sandbox);
  assert.strictEqual(selectedId(), 4);
  assert.strictEqual(document.activeElement.parentElement.dataset.tabId, '4');

  searchInput.focus();
  searchInput.listeners.input({ target: { value: 'help' } });
  assert.strictEqual(selectedId(), 3, '更改查询应重新选择最佳匹配');
  assert.strictEqual(vm.runInContext('state.selectedResultKey', sandbox), null);
  assert.strictEqual(document.activeElement, searchInput);

  searchInput.listeners.input({ target: { value: 'alpha' } });
  sandbox.selectSearchResult(3, true);
  assert.strictEqual(selectedId(), 3);
  vm.runInContext('state.currentWindowId = 1;', sandbox);
  let releaseOldOverview;
  sandbox.sendMessage = () => new Promise((resolve) => { releaseOldOverview = resolve; });
  const oldOverview = sandbox.loadDuplicateOverview();
  sandbox.sendMessage = async (action, payload) => {
    if (action === 'close-search-result-tab') {
      if (payload.tabId === 3 && payload.expectedUrl === 'https://example.test/three') {
        return { changedTab: { id: 3, windowId: 1, title: 'Alpha 新页面', url: 'https://example.test/changed' } };
      }
      if (payload.tabId === 3) {
        assert.strictEqual(payload.expectedUrl, 'https://example.test/changed');
      }
      return { closedTabId: payload.tabId };
    }
    assert.strictEqual(action, 'get-duplicate-overview');
    assert.strictEqual(payload.windowId, 1);
    return { duplicateCount: 1 };
  };
  const closeButton = list.querySelector('.is-selected .quick-result-close-button');
  await closeButton.listeners.click({ currentTarget: closeButton, stopPropagation() {} });
  assert.strictEqual(vm.runInContext('state.tabs.find(t => t.id === 3).title', sandbox), 'Alpha 新页面');
  assert.strictEqual(vm.runInContext('state.closedTabIds.has(3)', sandbox), false);
  assert.strictEqual(selectedId(), 3);
  const refreshedCloseButton = list.querySelector('.is-selected .quick-result-close-button');
  await refreshedCloseButton.listeners.click({ currentTarget: refreshedCloseButton, stopPropagation() {} });
  assert.strictEqual(selectedId(), 2, '末项消失后应选择相邻项，不能循环到第一项');
  assert.strictEqual(document.activeElement.parentElement.dataset.tabId, '2');
  releaseOldOverview({ duplicateCount: 2 });
  await oldOverview;
  assert.strictEqual(document.getElementById('quickStatusText').textContent, '3 个标签 · 2 个窗口');
  assert.strictEqual(document.getElementById('duplicateHintText').textContent, '1 个重复');
  sandbox.loadAllTabsAfterInitialRender(vm.runInContext('state.loadVersion', sandbox));
  await timers.shift()();
  assert.strictEqual(vm.runInContext('state.tabs.some((tab) => tab.id === 3)', sandbox), false);
  await sandbox.closeSearchResultTab(vm.runInContext('state.tabs.find((tab) => tab.id === 4)', sandbox));
  assert.strictEqual(document.getElementById('quickStatusText').textContent, '2 个标签 · 1 个窗口');
  vm.runInContext('state.tabs = []; renderTabs();', sandbox);
  assert.strictEqual(selectedId(), undefined);
  assert.strictEqual(document.activeElement, list);

  const searchState = vm.runInContext('state', sandbox);
  searchState.tabs = Array.from({ length: 99 }, (_, i) => ({ id: i + 100, title: 'Alpha', url: 'https://open.test/' + i }));
  searchState.recentlyClosedTabs = [historyRow];
  searchState.recentlyClosedTabsLoaded = true;
  sandbox.renderTabs();
  sandbox.selectSearchResult(99, false);
  sandbox.sendMessage = async (action, payload) => {
    assert.strictEqual(action, 'get-recently-closed-tabs');
    assert.strictEqual(payload.selectedResult.id, historyRow.id);
    return { recentlyClosedTabs: [
      { ...historyRow, id: 'closed-newer', url: 'https://history.test/new', closedAt: 200 }, historyRow
    ] };
  };
  sandbox.invalidateRecentlyClosedTabs();
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(searchState.visibleTabs.length, 100);
  assert.strictEqual(searchState.selectedIndex, 99);
  press('Enter');
  assert.strictEqual(openedIds.at(-1), historyRow.id, '第 100 条被新记录挤出时仍应恢复原页');
}

async function assertPopupRuleAndDuplicateReviewUpdates() {
  const elements = new Map();
  const document = {
    addEventListener() {}, querySelectorAll() { return []; }, querySelector() { return null; },
    createElement: createPopupTestElement,
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, createPopupTestElement());
      }
      return elements.get(id);
    }
  };
  const tabs = [
    { id: 1, windowId: 7, url: 'https://a.example.test', title: '项目一', lastAccessed: 100 },
    { id: 2, windowId: 7, url: 'https://b.example.test', title: '项目二' },
    { id: 3, windowId: 8, url: 'https://other.test', title: '项目三' }
  ];
  const oldSettings = backgroundSandbox.normalizeSettings({ groupRules: [{
    id: 'project', name: '项目规则', targetTitle: '旧组',
    conditionTree: makeConditionTree([{ field: 'title', operator: 'contains', value: '项目' }])
  }] });
  const settings = backgroundSandbox.normalizeSettings({ minTabsPerGroup: 2 });
  const sandbox = { URL, document, chrome: { tabs: { query: async () => tabs } } };
  vm.createContext(sandbox);
  vm.runInContext(groupingContent, sandbox);
  vm.runInContext(popupJsContent, sandbox);
  Object.assign(vm.runInContext('state', sandbox), {
    currentWindowId: 7, settings: oldSettings, recentlyClosedTabsLoaded: true,
    tabs: sandbox.buildPopupTabSnapshots(tabs, { currentWindowId: 7, normalizedSettings: oldSettings }),
    groups: [{ groupKey: 'custom:旧组', title: '旧组' }]
  });
  sandbox.sendMessage = async (action, payload) => {
    if (action === 'delete-group-rule') {
      return { rule: oldSettings.groupRules[0], settings };
    }
    assert.strictEqual(action, 'get-management-state');
    assert.strictEqual(payload.windowId, 7);
    return { settings, groups: backgroundSandbox.buildGroupSummaries(tabs.filter((tab) => tab.windowId === 7), settings) };
  };
  await sandbox.applyGroupRuleMutationWithoutReload('delete-group-rule', { ruleId: 'project' });
  const state = vm.runInContext('state', sandbox);
  assert.deepStrictEqual(Array.from(state.groups, (group) => group.groupKey), ['example.test']);
  assert.deepStrictEqual(Array.from(state.tabs, (tab) => tab.groupKey), ['example.test', 'example.test', 'other.test']);
  assert.strictEqual(state.tabs[0].lastAccessedAt, 100);
  assert.strictEqual(state.tabs[2].isCurrentWindow, false);
  assert.strictEqual(state.recentlyClosedTabsLoaded, false);

  state.settings.groupRules = [
    { name: '文档', targetTitle: '工作', targetGroupKey: 'custom:工作', enabled: true },
    { name: '表格', targetTitle: '工作', targetGroupKey: 'custom:工作#2', enabled: true }
  ];
  const choice = document.getElementById('groupRuleTargetChoice');
  const choices = [];
  choice.appendChild = (option) => choices.push([option.value, option.textContent]);
  sandbox.renderRuleGroupChoices('工作');
  assert.strictEqual(choice.disabled, false);
  assert.strictEqual(choice.value, '');
  assert.deepStrictEqual(choices, [
    ['', '请选择分组'], ['custom:工作', '文档（custom:工作）'], ['custom:工作#2', '表格（custom:工作#2）']
  ]);
  sandbox.renderRuleGroupChoices('新组');
  assert.strictEqual(choice.disabled, true);
  assert.strictEqual(document.getElementById('groupRuleTargetChoiceField').hidden, true);

  const review = document.getElementById('duplicateReviewList');
  const checkbox = createPopupTestElement();
  checkbox.dataset.duplicateKey = 'a';
  let toggleCheckbox;
  checkbox.addEventListener = (event, listener) => { toggleCheckbox = listener; };
  review.querySelectorAll = () => [checkbox];
  let rowsRendered = 0;
  review.appendChild = () => { rowsRendered += 1; };
  Object.assign(state.duplicateReview, {
    visible: true, groups: [{ duplicateKey: 'a', closeCount: 2 }, { duplicateKey: 'b', closeCount: 1 }],
    selectedGroupKeys: new Set(['a', 'b'])
  });
  sandbox.renderDuplicateReview();
  checkbox.checked = false;
  toggleCheckbox();
  assert.strictEqual(document.getElementById('closeSelectedDuplicatesButton').textContent, '关闭已选 1 个');
  checkbox.checked = true;
  toggleCheckbox();
  assert.strictEqual(document.getElementById('closeSelectedDuplicatesButton').textContent, '关闭已选 3 个');
  assert.strictEqual(rowsRendered, 2);
}

async function assertOrganizeMinimalWritesContract() {
  let tabs = [];
  let settings = { minTabsPerGroup: 2 };
  const groups = new Map();
  const writes = [];
  const queries = [];
  const badges = [];
  let focusedWindowId = 1;
  let failMoveId = null;
  let failGrouping = false;
  let failGroupReadId = null;
  let failGroupUpdateId = null;
  let nextGroupId = 100;
  const sandbox = { URL, chrome: {
    runtime: { onMessage: { addListener() {} } },
    commands: { onCommand: { addListener() {} } },
    action: {
      async setBadgeText({ text }) { badges.push(text); },
      async setBadgeBackgroundColor() {}
    },
    windows: { getCurrent: async () => ({ id: focusedWindowId }) },
    storage: { session: makeSessionStorage(), local: { get: async () => ({ 'tabgod.settings': settings }) } },
    tabs: {
      async query(query) {
        queries.push({ ...query });
        return tabs.filter((tab) => tab.windowId === (query.currentWindow ? focusedWindowId : query.windowId))
          .filter((tab) => query.groupId === undefined || tab.groupId === query.groupId)
          .map((tab) => ({ ...tab }));
      },
      async get(id) {
        const tab = tabs.find((item) => item.id === id);
        if (!tab) {
          throw new Error('标签已关闭');
        }
        return { ...tab };
      },
      async move(id, { index }) {
        writes.push(['move', id, index]);
        focusedWindowId = 2;
        if (id === failMoveId) {
          throw new Error('正在拖动标签');
        }
        const position = tabs.findIndex((tab) => tab.id === id);
        const [tab] = tabs.splice(position, 1);
        tabs.splice(index, 0, tab);
        tabs.filter((item) => item.windowId === 1).forEach((item, i) => { item.index = i; });
        return { ...tab };
      },
      async group({ tabIds, createProperties, groupId }) {
        if (groupId !== undefined) {
          writes.push(['add-to-group', groupId, ...tabIds]);
          assert.ok(groups.has(groupId));
          assert.strictEqual(createProperties, undefined);
          tabs.filter((tab) => tabIds.includes(tab.id)).forEach((tab) => {
            tab.groupId = groupId;
          });
          return groupId;
        }
        writes.push(['group', ...tabIds]);
        if (failGrouping) {
          throw new Error('创建分组失败');
        }
        const id = nextGroupId++;
        tabs.filter((tab) => tabIds.includes(tab.id)).forEach((tab) => {
          tab.groupId = id;
          tab.windowId = createProperties?.windowId ?? focusedWindowId;
        });
        groups.set(id, { id, windowId: createProperties.windowId, title: '', color: 'grey' });
        return id;
      },
      async ungroup(tabIds) {
        writes.push(['ungroup', ...tabIds]);
        tabs.filter((tab) => tabIds.includes(tab.id)).forEach((tab) => { tab.groupId = -1; });
      }
    },
    tabGroups: {
      async query({ windowId }) {
        return Array.from(groups.values()).filter((group) => group.windowId === windowId);
      },
      async get(id) {
        if (id === failGroupReadId) {
          throw new Error('分组已消失');
        }
        return { ...groups.get(id) };
      },
      async update(id, properties) {
        writes.push(['update', id, { ...properties }]);
        if (id === failGroupUpdateId) {
          throw new Error('分组更新失败');
        }
        Object.assign(groups.get(id), properties);
      }
    }
  } };
  vm.createContext(sandbox);
  vm.runInContext(groupingContent, sandbox);
  loadBackground(sandbox);
  const tab = (id, host, groupId = -1, pinned = false) => ({
    id, url: `https://${host}/`, title: host, windowId: 1, groupId, pinned
  });
  const setTabs = (values) => {
    tabs = values.map((value, index) => ({ ...value, index }));
    focusedWindowId = 1;
    writes.length = 0;
    queries.length = 0;
  };
  groups.set(10, { id: 10, windowId: 1, title: 'example', color: 'blue', collapsed: true });
  setTabs([tab(1, 'fixed.test', -1, true), tab(2, 'b.example.com', 10), tab(3, 'a.example.com', 10)]);
  // 另一窗口在整理期间变为活动窗口，不能改变后续分组的操作范围。
  tabs.push({ ...tab(9, 'foreign.test'), windowId: 2, index: 0 });
  const first = await sandbox.organizeTabs();
  assert.deepStrictEqual(tabs.filter((item) => item.windowId === 1).map((item) => item.id), [1, 3, 2]);
  assert.deepStrictEqual(writes, [['move', 3, 1]]);
  assert.strictEqual(first.movedCount, 1);
  assert.strictEqual(first.unchangedCount, 2);
  assert.strictEqual(first.failedMoveCount, 0);
  assert.deepStrictEqual(queries, [{ windowId: 1 }, { windowId: 1 }, { windowId: 1, groupId: 10 }, { windowId: 1 }]);
  assert.strictEqual(groups.get(10).collapsed, true);

  focusedWindowId = 1;
  writes.length = 0;
  const second = await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, [], '重复整理不得移动标签、重建分组或重复更新元信息');
  assert.strictEqual(second.unchangedCount, 3);
  assert.strictEqual(popupSandbox.formatActionResult('organize-tabs', second), '已是目标顺序与分组，无需调整');

  groups.get(10).title = '旧名称';
  writes.length = 0;
  const renamed = await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, [['update', 10, { title: 'example', color: 'blue' }]]);
  assert.strictEqual(renamed.updatedGroupCount, 1);

  groups.get(10).color = 'red';
  writes.length = 0;
  await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, [['update', 10, { title: 'example', color: 'blue' }]]);

  // 弹窗发出的窗口编号在后台收到消息时仍然有效，即使焦点已切到另一窗口。
  setTabs([tab(11, 'a.alpha.com'), tab(12, 'b.beta.com'), tab(13, 'b.alpha.com'), tab(14, 'a.beta.com')]);
  tabs.push({ ...tab(19, 'foreign.test'), windowId: 2, index: 0 });
  focusedWindowId = 2;
  const regrouped = await sandbox.handleMessage({ action: 'organize-tabs', windowId: 1 });
  assert.ok(queries.every((query) => query.windowId === 1));
  assert.deepStrictEqual(tabs.filter((item) => item.windowId === 1).map((item) => item.id), [11, 13, 14, 12]);
  assert.deepStrictEqual(tabs.filter((item) => item.windowId === 2).map((item) => item.id), [19]);
  assert.strictEqual(regrouped.movedCount, 1);
  assert.strictEqual(regrouped.groupCount, 2);
  focusedWindowId = 1;
  writes.length = 0;
  await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, []);

  settings = { minTabsPerGroup: 3 };
  const ungrouped = await sandbox.organizeTabs();
  assert.strictEqual(ungrouped.ungroupedTabCount, 4);
  assert.strictEqual(writes.filter(([kind]) => kind === 'ungroup').length, 2);
  writes.length = 0;
  await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, []);

  settings = { minTabsPerGroup: 2 };
  const orderedTabs = Array.from({ length: 100 }, (_, i) => tab(i + 1, `s${String(i).padStart(3, '0')}.example.com`, 10));
  setTabs([orderedTabs.at(-1), ...orderedTabs.slice(0, -1)]);
  const rotation = await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, [['move', 100, 99]]);
  assert.strictEqual(rotation.unchangedCount, 99);
  assert.deepStrictEqual(tabs.map((item) => item.id), orderedTabs.map((item) => item.id));

  setTabs([tab(101, 'a.example.com'), ...orderedTabs]);
  const extended = await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, [['add-to-group', 10, 101]]);
  assert.strictEqual(extended.groupCount, 0);
  assert.strictEqual(extended.updatedGroupCount, 1);
  assert.strictEqual(groups.get(10).collapsed, true);
  assert.ok(popupSandbox.formatActionResult('organize-tabs', extended).includes('更新 1 个分组'));
  writes.length = 0;
  await sandbox.organizeTabs();
  assert.deepStrictEqual(writes, []);

  const overlap = await sandbox.reconcileWindowGroupsFromTabs([dailyReport], overlappingThresholdSettings);
  assert.strictEqual(overlap.groupedCount, 0);
  assert.deepStrictEqual(writes, []);

  setTabs([tab(1, 'fixed.test', -1, true), tab(2, 'z.example.com', 10), tab(3, 'b.example.com', 10), tab(4, 'a.example.com', 10)]);
  failMoveId = 4;
  const partial = await sandbox.handleCommand('organize-tabs');
  assert.strictEqual(partial.success, false);
  assert.strictEqual(partial.result.failedMoveCount, 1);
  assert.strictEqual(partial.result.movedCount, 1);
  assert.strictEqual(partial.result.unchangedCount, 2);
  assert.deepStrictEqual(writes.filter(([, id]) => id === 4), [['move', 4, 1]]);
  assert.deepStrictEqual(tabs.filter((item) => item.id !== 4).map((item) => item.id), [1, 3, 2]);
  assert.ok(queries.slice(1).every((query) => query.windowId === 1));
  assert.strictEqual(badges.at(-1), '!');
  assert.ok(popupSandbox.formatActionResult('organize-tabs', partial.result).includes('1 个标签未能移动'));

  failMoveId = null;
  failGrouping = true;
  setTabs([tab(21, 'a.example.com'), tab(22, 'b.example.com')]);
  const groupFailure = await sandbox.handleCommand('organize-tabs');
  assert.strictEqual(groupFailure.success, false);
  assert.strictEqual(groupFailure.result.failedGroupCount, 1);
  assert.strictEqual(badges.at(-1), '!');
  assert.ok(popupSandbox.formatActionResult('organize-tabs', groupFailure.result).includes('分组调整失败'));

  failGrouping = false;
  failGroupReadId = 80;
  failGroupUpdateId = 81;
  groups.set(80, { id: 80, windowId: 1, title: 'a', color: 'blue', collapsed: false });
  groups.set(81, { id: 81, windowId: 1, title: '旧标题', color: 'grey', collapsed: false });
  setTabs([tab(1, 'a.test', 80), tab(2, 'a.test', 80), tab(3, 'b.test', 81), tab(4, 'b.test', 81),
    tab(5, 'c.test'), tab(6, 'c.test')]);
  const partialGroups = await sandbox.organizeTabs();
  assert.strictEqual(partialGroups.failedGroupCount, 2);
  assert.strictEqual(partialGroups.groupCount, 1);
  assert.strictEqual(groups.get(nextGroupId - 1).title, 'c');

  // 读到排序快照后把待移动标签拖到另一个窗口，写入前须跳过它。
  setTabs([tab(21, 'z.example.com'), tab(22, 'a.example.com'), tab(23, 'b.example.com')]);
  const getTab = sandbox.chrome.tabs.get;
  sandbox.chrome.tabs.get = async (id) => {
    if (id === 21) {
      tabs.find((item) => item.id === id).windowId = 2;
    }
    return getTab(id);
  };
  await sandbox.organizeTabs(1);
  assert.ok(!writes.some(([kind, id]) => kind === 'move' && id === 21));
  assert.strictEqual(tabs.find((item) => item.id === 21).windowId, 2);
  sandbox.chrome.tabs.get = getTab;

  // 第一组完成后移走第二组的一员，剩下的一页低于阈值，两页都不应被建组。
  setTabs([tab(31, 'a.test'), tab(32, 'a.test'), tab(33, 'b.test'), tab(34, 'b.test')]);
  const groupTabs = sandbox.chrome.tabs.group;
  sandbox.chrome.tabs.group = async (request) => {
    const id = await groupTabs(request);
    if (request.tabIds.includes(31)) {
      tabs.find((item) => item.id === 34).windowId = 2;
    }
    return id;
  };
  const remaining = await sandbox.organizeTabs(1);
  assert.strictEqual(remaining.groupCount, 1);
  assert.deepStrictEqual(tabs.slice(2).map((item) => [item.windowId, item.groupId]), [[1, -1], [2, -1]]);
  sandbox.chrome.tabs.group = groupTabs;

  // 两次保存都已写入时，后一次调整仍需等前一次建组完成，再按新阈值解组。
  setTabs([tab(41, 'one.test'), tab(42, 'one.test')]);
  let releaseGroup;
  const firstGroupStarted = new Promise((started) => {
    sandbox.chrome.tabs.group = async (request) => {
      await new Promise((resolve) => {
        releaseGroup = resolve;
        started();
      });
      return groupTabs(request);
    };
  });
  sandbox.chrome.storage.local.set = async (values) => { settings = values['tabgod.settings']; };
  const saveThreshold = (value) => sandbox.handleMessage({
    action: 'update-settings', windowId: 1, settings: { minTabsPerGroup: value }
  });
  const firstSave = saveThreshold(2);
  await firstGroupStarted;
  const lastSave = saveThreshold(3);
  let otherWindowDone = false;
  const otherWindow = sandbox.organizeTabs(2).then(() => { otherWindowDone = true; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(settings.minTabsPerGroup, 3);
  assert.strictEqual(otherWindowDone, true, '其他窗口可以在本窗口等待建组期间完成整理');
  releaseGroup();
  const [firstResult, lastResult] = await Promise.all([firstSave, lastSave]);
  await otherWindow;
  assert.strictEqual(firstResult.groupedCount, 1);
  assert.strictEqual(lastResult.ungroupedTabCount, 2);
  assert.ok(tabs.every((item) => item.groupId === -1));

  // 旧弹窗定位窗口较慢时，后到的新弹窗保存不应颠倒落盘与分组的先后次序。
  sandbox.chrome.tabs.group = groupTabs;
  let resolveWindow;
  sandbox.chrome.windows.getCurrent = () => new Promise((resolve) => { resolveWindow = resolve; });
  const legacySave = sandbox.handleMessage({ action: 'update-settings', settings: { minTabsPerGroup: 2 } });
  const newerSave = saveThreshold(3);
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(settings.minTabsPerGroup, 2, '配置可以在原窗口定位完成前保存');
  resolveWindow({ id: 1 });
  await Promise.all([legacySave, newerSave]);
  assert.strictEqual(settings.minTabsPerGroup, 3);
  assert.ok(tabs.every((item) => item.groupId === -1));

  // 手建跨域组被拆开后，重建原组必须保留成员、颜色和折叠状态。
  settings = { minTabsPerGroup: 2 };
  const sourceGroup = { id: 91, windowId: 1, title: '周五上线', color: 'purple', collapsed: true };
  groups.set(sourceGroup.id, sourceGroup);
  const manualLayout = () => [
    tab(71, 'doc.test', 91), tab(72, 'code.test', 91), tab(73, 'solo.test')
  ];
  const recordKey = sandbox.TabGodGrouping.getOrganizeUndoKey(1);
  const recordForWindow = async () => (await sandbox.chrome.storage.session.get(recordKey))[recordKey];
  const undo = (id) => sandbox.handleMessage({ action: 'undo-organize', windowId: 1, recordId: id });
  setTabs(manualLayout());
  await sandbox.organizeTabs(1);
  const firstRecord = await recordForWindow();
  assert.ok(!JSON.stringify(firstRecord).includes('https://'));
  await sandbox.organizeTabs(1);
  assert.equal((await recordForWindow()).id, firstRecord.id);
  await assert.rejects(undo('旧弹窗的记录'), /已更新/);
  setTabs([tabs[0], tab(74, 'new.test'), ...tabs.slice(1)]);
  await assert.rejects(undo(firstRecord.id), /新页的位置会拆开/);
  assert.deepStrictEqual(writes, []);
  assert.equal(await recordForWindow(), undefined);

  setTabs(manualLayout());
  await sandbox.organizeTabs(1);
  const retryRecord = await recordForWindow();
  // 一页离开原窗口，一页新开。恢复组名临时失败后，重试复用刚建好的组。
  setTabs([tabs[0], tabs[1], tab(75, 'new.test')]);
  tabs.push({ ...tab(73, 'solo.test'), windowId: 2, index: 0 });
  failGroupUpdateId = nextGroupId;
  const queryGroups = sandbox.chrome.tabGroups.query;
  sandbox.chrome.tabs.group = async (options) => {
    const id = await groupTabs(options);
    sandbox.chrome.tabs.group = groupTabs;
    sandbox.chrome.tabGroups.query = async () => {
      sandbox.chrome.tabGroups.query = queryGroups;
      throw new Error('暂时读不到新建的组');
    };
    return id;
  };
  const interruptedRead = await undo(retryRecord.id);
  assert.equal(interruptedRead.partial, true);
  assert.match(interruptedRead.message, /暂时读不到新建的组/);
  const interrupted = await undo(retryRecord.id);
  assert.equal(interrupted.partial, true);
  assert.match(interrupted.message, /待恢复 0 个标签、1 个分组/);
  assert.equal((await recordForWindow()).id, retryRecord.id);
  failGroupUpdateId = null;
  writes.length = 0;
  assert.equal((await undo(retryRecord.id)).partial, false);
  assert.deepStrictEqual(writes.map(([kind]) => kind), ['update']);
  assert.deepStrictEqual(tabs.map((item) => [item.id, item.windowId]), [[71, 1], [72, 1], [75, 1], [73, 2]]);
  assert.equal(tabs[0].groupId, tabs[1].groupId);
  assert.notEqual(tabs[0].groupId, 91);
  const rebuilt = groups.get(tabs[0].groupId);
  assert.deepStrictEqual([rebuilt.title, rebuilt.color, rebuilt.collapsed], ['周五上线', 'purple', true]);
  assert.equal(await recordForWindow(), undefined);

  // 整理正在改组名时，用户拖动了另外两页，不能把这次拖动也记成插件的改动。
  setTabs([tab(71, 'doc.test', 91), tab(72, 'doc.test', 91), tab(73, 'y.test'), tab(74, 'z.test')]);
  const updateGroup = sandbox.chrome.tabGroups.update;
  sandbox.chrome.tabGroups.update = async (id, props) => {
    await updateGroup(id, props);
    [tabs[2], tabs[3]] = [tabs[3], tabs[2]];
    tabs.forEach((item, index) => { item.index = index; });
  };
  const concurrentEdit = await sandbox.organizeTabs(1);
  assert.match(concurrentEdit.undoWarning, /其他标签被移动/);
  assert.equal(await recordForWindow(), undefined);
  assert.deepStrictEqual(tabs.map((item) => item.id), [71, 72, 74, 73]);
}

async function assertManagementStateContract() {
  const storageReads = [];
  const tabQueries = [];
  const sandbox = { URL, chrome: {
    runtime: { onMessage: { addListener() {} } },
    commands: { onCommand: { addListener() {} } },
    storage: { local: {
      async get(keys) {
        storageReads.push(Array.from(keys));
        return { 'tabgod.settings': { minTabsPerGroup: 2 } };
      }
    } },
    tabs: {
      async query(query) {
        tabQueries.push({ ...query });
        return [
          { id: 1, url: 'https://a.example.com', windowId: 1, groupId: -1, index: 0 },
          { id: 2, url: 'https://b.example.com', windowId: 1, groupId: -1, index: 1 }
        ];
      }
    }
  } };
  vm.createContext(sandbox);
  vm.runInContext(groupingContent, sandbox);
  loadBackground(sandbox);

  const result = await sandbox.handleMessage({ action: 'get-management-state' });
  assert.deepStrictEqual(Object.keys(result).sort(), ['groups', 'settings']);
  assert.strictEqual(result.groups.length, 1);
  assert.strictEqual(result.groups[0].tabCount, 2);
  assert.deepStrictEqual(storageReads, [['tabgod.settings']]);
  assert.deepStrictEqual(tabQueries, [{ currentWindow: true }]);

  // 旧弹窗仍可能发出消息；后台必须拒绝这些操作，不能继续读写已保存数据或操作标签。
  for (const action of [
    'save-workspace', 'restore-workspace', 'restore-workspace-new-window',
    'rename-workspace', 'delete-workspace', 'toggle-workspace-favorite', 'close-saved-tabs'
  ]) {
    await assert.rejects(() => sandbox.handleMessage({ action }), /未知操作/);
  }
  assert.deepStrictEqual({ ...await sandbox.handleCommand('save-session') }, { handled: false, success: false });
  assert.strictEqual(storageReads.length, 1);
  assert.strictEqual(tabQueries.length, 1);
}

async function assertRuleMatchPreviewContract() {
  const state = vm.runInContext('state', popupSandbox);
  const { tabs, storage } = popupSandbox.chrome;
  const original = {
    query: tabs.query, get: storage.local.get, append: popupSandbox.appendRulePreviewList,
    editor: state.ruleEditor, windowId: state.currentWindowId
  };
  const rule = (id, field, value, enabled = true) => ({
    id, name: id, targetTitle: '同一组', targetGroupKey: 'custom:同一组', enabled,
    conditionTree: makeConditionTree([{ field, operator: 'contains', value }])
  });
  const earlier = rule('代码评审', 'title', 'PR');
  const draft = rule('当前草稿', 'hostname', 'example.test');
  const raw = Array.from({ length: 105 }, (_, index) => ({
    id: index + 1, index, title: index === 0 ? 'PR' : '项目', pendingUrl: 'https://example.test/' + index
  })).reverse();
  raw.push({ ...raw[0], id: 200, pinned: true });
  let reads = 0;
  const lists = new Map();
  try {
    state.currentWindowId = 7;
    state.ruleEditor = { visible: true, editingRuleId: '', draft, preview: null };
    tabs.query = async (query) => {
      assert.deepStrictEqual({ ...query }, { windowId: 7 });
      reads += 1;
      return raw;
    };
    storage.local.get = async () => ({ 'tabgod.settings': {
      groupRules: [rule('停用', 'title', '项目', false), earlier], minTabsPerGroup: 200
    } });
    popupSandbox.appendRulePreviewList = (_, label, pages) => lists.set(label, Array.from(pages));
    const summary = () => popupSandbox.document.getElementById('ruleMatchSummary').textContent;
    await popupSandbox.loadRuleMatchPreview();
    assert.equal(summary(), '符合条件 105 页，本规则生效 104 页，前面的规则先匹配 1 页');
    assert.equal(lists.get('本规则生效')[0].tab.id, 2);
    assert.equal(lists.get('前面的规则先匹配')[0].earlierRule, '代码评审');
    state.ruleEditor.draft.enabled = false;
    popupSandbox.renderRuleMatchPreview();
    assert.match(summary(), /已停用/);
    state.ruleEditor.draft.enabled = true;
    draft.conditionTree.children.push({ type: 'condition', field: 'title', operator: 'contains', value: '' });
    popupSandbox.renderRuleMatchPreview();
    assert.equal(summary(), '请补全匹配条件');
    draft.conditionTree.children[1].value = '其他';
    popupSandbox.renderRuleMatchPreview();
    assert.match(summary(), /没有符合条件/);
    draft.conditionTree.logic = 'or';
    popupSandbox.renderRuleMatchPreview();
    assert.match(summary(), /符合条件 105 页/);
    assert.equal(reads, 1, '输入只重算草稿，不重新读取窗口');
    state.ruleEditor.editingRuleId = earlier.id;
    await popupSandbox.loadRuleMatchPreview();
    assert.match(summary(), /本规则生效 105 页/);

    let resolveOld;
    const slow = new Promise((resolve) => { resolveOld = resolve; });
    tabs.query = () => slow;
    const older = popupSandbox.loadRuleMatchPreview();
    await new Promise((resolve) => setImmediate(resolve));
    tabs.query = async () => { throw new Error('无法读取测试窗口'); };
    await popupSandbox.loadRuleMatchPreview();
    resolveOld(raw);
    await older;
    assert.equal(summary(), '无法读取测试窗口');
  } finally {
    tabs.query = original.query;
    storage.local.get = original.get;
    popupSandbox.appendRulePreviewList = original.append;
    state.ruleEditor = original.editor;
    state.currentWindowId = original.windowId;
  }
}

async function runAsyncChecks() {
  await assertManagementStateContract();
  await assertPopupPaintBeforeBrowserDataContract();
  await assertPopupProgressiveInitialLoadContract();
  await assertPopupUnifiedSearchStateContract();
  await assertPopupSearchInteractionContract();
  await assertSearchSelectionStabilityContract();
  await assertPopupRuleAndDuplicateReviewUpdates();
  await assertRuleMatchPreviewContract();
  await assertOrganizeMinimalWritesContract();

  const organizeWorkflowTabs = batchNormalizationTabs.slice(0, 12).map((tab) => Object.assign({}, tab, {
    windowId: 1, groupId: -1
  }));
  backgroundSandbox.chrome.windows = { getCurrent: async () => ({ id: 1 }) };
  backgroundSandbox.chrome.storage = {
    local: {
      get: async () => ({
        'tabgod.settings': batchNormalizationSettings
      })
    }
  };
  backgroundSandbox.chrome.sessions = {
    getRecentlyClosed: async () => {
      throw new Error('无法读取历史记录');
    }
  };
  await assert.rejects(() => backgroundSandbox.handleMessage({ action: 'get-recently-closed-tabs' }), /无法读取历史记录/);
  backgroundSandbox.chrome.tabs = {
    query: async () => organizeWorkflowTabs,
    get: async (id) => organizeWorkflowTabs.find((tab) => tab.id === id),
    move: async () => {},
    group: async () => null,
    ungroup: async () => {}
  };
  backgroundSandbox.chrome.tabGroups = {
    query: async () => [],
    update: async () => {}
  };

  backgroundNormalizeSettingsCallCount = 0;
  await backgroundSandbox.organizeTabs();
  assert.strictEqual(backgroundNormalizeSettingsCallCount, 1);

  backgroundBadgeCalls.length = 0;
  backgroundTimers.clear();
  const organizeCommandResult = await backgroundSandbox.handleCommand('organize-tabs');
  assert.strictEqual(organizeCommandResult.success, true);
  assert.ok(backgroundBadgeCalls.some((call) => call.type === 'text' && call.options.text === '✓'));
  const successBadgeTimer = Array.from(backgroundTimers.values())[0];
  assert.strictEqual(successBadgeTimer.delay, 3000);
  await successBadgeTimer.callback();
  assert.ok(backgroundBadgeCalls.some((call) => call.type === 'text' && call.options.text === ''));

  backgroundBadgeCalls.length = 0;
  const originalCommandQuery = backgroundSandbox.chrome.tabs.query;
  backgroundSandbox.chrome.tabs.query = async () => {
    throw new Error('模拟读取当前窗口失败');
  };
  const failedOrganizeCommandResult = await backgroundSandbox.handleCommand('organize-tabs');
  backgroundSandbox.chrome.tabs.query = originalCommandQuery;
  assert.strictEqual(failedOrganizeCommandResult.success, false);
  assert.ok(backgroundBadgeCalls.some((call) => call.type === 'text' && call.options.text === '!'));

  backgroundBadgeCalls.length = 0;
  const unknownCommandResult = await backgroundSandbox.handleCommand('unknown-command');
  assert.strictEqual(unknownCommandResult.handled, false);
  assert.strictEqual(backgroundBadgeCalls.length, 0);
  assert.strictEqual(backgroundCommandListeners.length, 1);
  const originalHandleCommand = backgroundSandbox.handleCommand;
  let shortcutWindowId;
  backgroundSandbox.handleCommand = (command, windowId) => {
    shortcutWindowId = windowId;
  };
  backgroundCommandListeners[0]('organize-tabs', { windowId: 42 });
  backgroundSandbox.handleCommand = originalHandleCommand;
  assert.strictEqual(shortcutWindowId, 42);

  const priorWindowId = vm.runInContext('state.currentWindowId', popupSandbox);
  const priorTimer = popupSandbox.window.setTimeout;
  popupSandbox.window.setTimeout = () => 0;
  popupSandbox.chrome.windows = { getCurrent: async () => ({ id: 43 }) };
  try {
    for (const [windowId, expected] of [[42, 42], [null, 43]]) {
      vm.runInContext(`state.currentWindowId = ${windowId};`, popupSandbox);
      assert.ok(await popupSandbox.runAction('organize-tabs', {}, { refresh: false }));
      assert.deepStrictEqual({ ...popupChromeCalls.messages.at(-1) }, { action: 'organize-tabs', windowId: expected });
    }
  } finally {
    vm.runInContext(`state.currentWindowId = ${priorWindowId};`, popupSandbox);
    popupSandbox.window.setTimeout = priorTimer;
    delete popupSandbox.chrome.windows;
  }

  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 201, title: '当前窗口页面', url: 'https://current.example.com/a', active: true, pinned: false, index: 0 }
  ];
  assert.strictEqual(
    (await backgroundSandbox.getDuplicateOverview()).duplicateCount,
    0
  );

  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 204, title: '当前窗口副本一', url: 'https://current.example.com/dup', active: true, pinned: false, index: 0 },
    { id: 205, title: '当前窗口副本二', url: 'https://current.example.com/dup', active: false, pinned: false, index: 1 }
  ];
  assert.strictEqual(
    (await backgroundSandbox.getDuplicateOverview()).duplicateCount,
    1
  );

  const duplicateCloseRemovedIds = [];
  const duplicateCloseKey = backgroundSandbox.normalizeUrlForDuplicate('https://example.com/dup');
  const duplicateCloseTabs = new Map([
    [301, { id: 301, title: '原保留页', url: 'https://example.com/dup', windowId: 31, active: false, pinned: false, audible: false, index: 0 }],
    [302, { id: 302, title: '已跳转页', url: 'https://example.com/changed', windowId: 31, active: false, pinned: false, audible: false, index: 1 }],
    [303, { id: 303, title: '已变为活动页', url: 'https://example.com/dup', windowId: 31, active: true, pinned: false, audible: false, index: 2 }],
    [304, { id: 304, title: '仍可关闭页', url: 'https://example.com/dup', windowId: 31, active: false, pinned: false, audible: false, index: 3 }],
    [305, { id: 305, title: '确认后新增页', url: 'https://example.com/dup', windowId: 31, active: false, pinned: false, audible: false, index: 4 }]
  ]);
  let duplicateCloseQueryCount = 0;
  backgroundSandbox.chrome.tabs = {
    query: async ({ windowId }) => {
      duplicateCloseQueryCount += 1;
      return Array.from(duplicateCloseTabs.values()).filter((tab) => tab.windowId === windowId);
    },
    get: async (tabId) => {
      if (!duplicateCloseTabs.has(tabId)) {
        throw new Error('标签不存在');
      }

      return duplicateCloseTabs.get(tabId);
    },
    remove: async (tabId) => {
      duplicateCloseRemovedIds.push(tabId);
      duplicateCloseTabs.delete(tabId);
    }
  };
  const duplicateCloseResult = await backgroundSandbox.closeSelectedDuplicateTabs(31, [{
    duplicateKey: duplicateCloseKey,
    closeTabIds: [302, 303, 304, 304]
  }]);
  assert.deepStrictEqual({ ...duplicateCloseResult }, {
    closedCount: 1,
    skippedCount: 2,
    failedCount: 0
  });
  assert.deepStrictEqual(duplicateCloseRemovedIds, [304]);
  assert.strictEqual(duplicateCloseQueryCount, 1);
  assert.strictEqual(duplicateCloseTabs.has(305), true);

  // 这两个 GBK 文件名分别为“中”和“文”，只有同一文件的追踪链接可以关闭。
  for (const [id, query] of [[311, 'file=%D6%D0'], [312, 'file=%CE%C4'], [313, 'file=%D6%D0&utm_source=mail']]) {
    duplicateCloseTabs.set(id, { id, index: id, windowId: 32, url: `https://example.test/download?${query}` });
  }
  const fileScan = await backgroundSandbox.handleMessage({ action: 'scan-duplicates', windowId: 32 });
  assert.strictEqual(fileScan.groups.length, 1);
  assert.deepStrictEqual(Array.from(fileScan.groups[0].closeTabIds), [313]);
  const fileClose = await backgroundSandbox.handleMessage({ action: 'close-selected-duplicates', windowId: 32, groups: fileScan.groups });
  assert.strictEqual(fileClose.closedCount, 1);
  assert.deepStrictEqual(duplicateCloseRemovedIds, [304, 313]);

  backgroundSandbox.chrome.tabs = {
    query: async () => [],
    get: async () => {
      throw new Error('不应复核已消失的组');
    },
    remove: async () => {
      throw new Error('不应关闭已消失的组');
    }
  };
  const disappearedGroupResult = await backgroundSandbox.closeSelectedDuplicateTabs(31, [{
    duplicateKey: duplicateCloseKey,
    closeTabIds: [401, 401, 402]
  }]);
  assert.deepStrictEqual({ ...disappearedGroupResult }, {
    closedCount: 0,
    skippedCount: 2,
    failedCount: 0
  });

  const pendingKeeperTabs = new Map([
    [501, { id: 501, url: 'https://example.com/pending', pendingUrl: 'https://example.com/next', windowId: 31, active: false, pinned: false, audible: false, index: 0 }],
    [502, { id: 502, url: 'https://example.com/pending', windowId: 31, active: false, pinned: false, audible: false, index: 1 }],
    [503, { id: 503, url: 'https://example.com/pending', windowId: 31, active: false, pinned: false, audible: false, index: 2 }]
  ]);
  let pendingKeeperRemoveCount = 0;
  backgroundSandbox.chrome.tabs = {
    query: async () => Array.from(pendingKeeperTabs.values()),
    get: async (tabId) => pendingKeeperTabs.get(tabId),
    remove: async () => {
      pendingKeeperRemoveCount += 1;
    }
  };
  const pendingKeeperResult = await backgroundSandbox.closeSelectedDuplicateTabs(31, [{
    duplicateKey: backgroundSandbox.normalizeUrlForDuplicate('https://example.com/pending'),
    closeTabIds: [502, 503]
  }]);
  assert.deepStrictEqual({ ...pendingKeeperResult }, {
    closedCount: 0,
    skippedCount: 2,
    failedCount: 0
  });
  assert.strictEqual(pendingKeeperRemoveCount, 0);

  const pendingScan = await backgroundSandbox.scanDuplicateTabs(31);
  assert.strictEqual(pendingScan.groups[0].keepTabId, 502);
  assert.deepStrictEqual(Array.from(pendingScan.groups[0].closeTabIds), [503]);
  const stableCopies = await backgroundSandbox.closeSelectedDuplicateTabs(31, pendingScan.groups);
  assert.deepStrictEqual({ ...stableCopies }, { closedCount: 1, skippedCount: 0, failedCount: 0 });
  backgroundSandbox.chrome.tabs.get = async (tabId) => tabId === 502
    ? { ...pendingKeeperTabs.get(502), pendingUrl: 'https://example.com/next' } : pendingKeeperTabs.get(tabId);
  const keeperStartedNavigation = await backgroundSandbox.closeSelectedDuplicateTabs(31, pendingScan.groups);
  assert.strictEqual(keeperStartedNavigation.skippedCount, 1);
  assert.strictEqual(pendingKeeperRemoveCount, 1);

  const missingTargetTabs = new Map([
    [601, { id: 601, url: 'https://example.com/missing', windowId: 31, active: false, pinned: false, audible: false, index: 0 }],
    [602, { id: 602, url: 'https://example.com/missing', windowId: 31, active: false, pinned: false, audible: false, index: 1 }],
    [603, { id: 603, url: 'https://example.com/missing', windowId: 31, active: false, pinned: false, audible: false, index: 2 }]
  ]);
  const missingTargetRemovedIds = [];
  let missingTargetSnapshotRead = false;
  backgroundSandbox.chrome.tabs = {
    query: async () => {
      missingTargetSnapshotRead = true;
      return Array.from(missingTargetTabs.values());
    },
    get: async (tabId) => {
      if (tabId === 602 && missingTargetSnapshotRead) {
        throw new Error('目标已消失');
      }

      return missingTargetTabs.get(tabId);
    },
    remove: async (tabId) => {
      missingTargetRemovedIds.push(tabId);
      missingTargetTabs.delete(tabId);
    }
  };
  const missingTargetResult = await backgroundSandbox.closeSelectedDuplicateTabs(31, [{
    duplicateKey: backgroundSandbox.normalizeUrlForDuplicate('https://example.com/missing'),
    closeTabIds: [602, 603]
  }]);
  assert.deepStrictEqual({ ...missingTargetResult }, {
    closedCount: 1,
    skippedCount: 1,
    failedCount: 0
  });
  assert.deepStrictEqual(missingTargetRemovedIds, [603]);

  const closeSearchResultRemovedIds = [];
  const closeSearchResultTabs = new Map([
    [101, { id: 101, title: '普通页面', url: 'https://example.com/a', windowId: 1, active: false, pinned: false, audible: false }],
    [102, { id: 102, title: '固定页面', url: 'https://example.com/pinned', windowId: 1, active: false, pinned: true, audible: false }],
    [103, { id: 103, title: '当前页面', url: 'https://example.com/current', windowId: 1, active: true, pinned: false, audible: false }],
    [104, { id: 104, title: '播放页面', url: 'https://example.com/audio', windowId: 1, active: false, pinned: false, audible: true }],
    [105, { id: 105, title: '其他窗口活动页', url: 'https://example.com/other-window', windowId: 2, active: true, pinned: false, audible: false }],
    [106, { id: 106, title: '消息入口页面', url: 'https://example.com/message', windowId: 1, active: false, pinned: false, audible: false }]
  ]);

  backgroundSandbox.chrome.windows = {
    getLastFocused: async () => ({ id: 1 })
  };
  backgroundSandbox.chrome.tabs.get = async (tabId) => {
    if (!closeSearchResultTabs.has(tabId)) {
      throw new Error('不存在');
    }

    return closeSearchResultTabs.get(tabId);
  };
  backgroundSandbox.chrome.tabs.remove = async (tabId) => {
    closeSearchResultRemovedIds.push(tabId);
    closeSearchResultTabs.delete(tabId);
  };

  await assert.rejects(() => backgroundSandbox.handleMessage({ action: 'close-search-result-tab', tabId: 101 }), /刷新搜索结果/);
  const changed = await backgroundSandbox.closeSearchResultTab(101, 'https://example.com/old');
  assert.strictEqual(changed.changedTab.url, 'https://example.com/a');
  closeSearchResultTabs.get(101).pendingUrl = 'https://example.com/next';
  const pending = await backgroundSandbox.closeSearchResultTab(101, 'https://example.com/a');
  assert.strictEqual(pending.changedTab.pendingUrl, 'https://example.com/next');
  assert.deepStrictEqual(closeSearchResultRemovedIds, []);
  delete closeSearchResultTabs.get(101).pendingUrl;
  const closeSearchResult = await backgroundSandbox.closeSearchResultTab(101, 'https://example.com/a');
  assert.deepStrictEqual({ ...closeSearchResult }, {
    closedTabId: 101,
    title: '普通页面',
    url: 'https://example.com/a'
  });
  assert.deepStrictEqual(closeSearchResultRemovedIds, [101]);

  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab('101'),
    /目标标签无效/
  );
  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab(999, 'https://example.com/missing'),
    /关闭失败，标签可能已经不存在/
  );
  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab(102, 'https://example.com/pinned'),
    /该标签受保护，未关闭/
  );
  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab(103, 'https://example.com/current'),
    /该标签受保护，未关闭/
  );
  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab(104, 'https://example.com/audio'),
    /该标签受保护，未关闭/
  );

  const otherWindowActiveResult = await backgroundSandbox.closeSearchResultTab(105, 'https://example.com/other-window');
  assert.deepStrictEqual({ ...otherWindowActiveResult }, {
    closedTabId: 105,
    title: '其他窗口活动页',
    url: 'https://example.com/other-window'
  });
  assert.deepStrictEqual(closeSearchResultRemovedIds, [101, 105]);

  const handleCloseResult = await backgroundSandbox.handleMessage({
    action: 'close-search-result-tab',
    tabId: 106, expectedUrl: 'https://example.com/message'
  });
  assert.strictEqual(handleCloseResult.closedTabId, 106);
  assert.deepStrictEqual(closeSearchResultRemovedIds, [101, 105, 106]);

  closeSearchResultTabs.set(101, { id: 101, title: '普通页面', url: 'https://example.com/a', windowId: 1, active: false, pinned: false, audible: false });

  const closeSearchResultRemovedCountBeforeReadFailure = closeSearchResultRemovedIds.length;
  backgroundSandbox.chrome.windows = {
    getLastFocused: async () => {
      throw new Error('读取失败');
    }
  };

  await assert.rejects(
    () => backgroundSandbox.closeSearchResultTab(101, 'https://example.com/a'),
    /该标签受保护，未关闭/
  );
  assert.strictEqual(closeSearchResultRemovedIds.length, closeSearchResultRemovedCountBeforeReadFailure);

  let storedSettingsForPriorityMove = {
    priorityGroups: [
      { groupKey: 'google.com', sortOrder: 0, starredAt: 1 },
      { groupKey: 'github.com', sortOrder: 1, starredAt: 2 }
    ]
  };
  backgroundSandbox.chrome.storage = {
    local: {
      get: async () => ({
        'tabgod.settings': storedSettingsForPriorityMove
      }),
      set: async (nextStored) => {
        storedSettingsForPriorityMove = nextStored['tabgod.settings'];
      }
    }
  };

  const priorityMoveResult = await backgroundSandbox.movePriorityGroup('github.com', 'up');

  assert.strictEqual(priorityMoveResult.moved, true);
  assert.deepStrictEqual(Array.from(storedSettingsForPriorityMove.priorityGroups, (group) => group.groupKey), ['github.com', 'google.com']);
  assert.deepStrictEqual(Array.from(storedSettingsForPriorityMove.priorityGroups, (group) => group.sortOrder), [0, 1]);

  storedSettingsForPriorityMove.priorityGroups = ['a.test', 'b.test', 'c.test'].map((groupKey, sortOrder) => ({ groupKey, sortOrder }));
  const moveVisibleGroup = { action: 'move-priority-group', groupKey: 'c.test', direction: 'up', adjacentGroupKey: 'a.test' };
  assert.strictEqual((await backgroundSandbox.handleMessage(moveVisibleGroup)).moved, true);
  assert.deepStrictEqual(Array.from(storedSettingsForPriorityMove.priorityGroups, (group) => group.groupKey), ['c.test', 'b.test', 'a.test']);
  assert.strictEqual((await backgroundSandbox.handleMessage(moveVisibleGroup)).moved, false);
  assert.strictEqual((await backgroundSandbox.handleMessage({ ...moveVisibleGroup, direction: 'down', adjacentGroupKey: 'gone.test' })).moved, false);

  const groupOperations = {
    grouped: [],
    ungrouped: [],
    updated: []
  };

  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 21, url: 'https://mail.google.com/inbox', pinned: false, groupId: 1 },
    { id: 22, url: 'https://docs.google.com/document', pinned: false, groupId: 1 },
    { id: 23, url: 'https://calendar.google.com/calendar', pinned: false, groupId: 1 },
    { id: 31, url: 'https://a.example.com', pinned: false, groupId: 2 },
    { id: 41, url: 'https://solo.test.com', pinned: false, groupId: 3 },
    { id: 51, url: 'https://pinned.test.com', pinned: true, groupId: 4 }
  ];
  backgroundSandbox.chrome.tabs = {
    query: async ({ windowId, groupId }) => {
      assert.strictEqual(windowId, 1);
      return (await backgroundSandbox.queryCurrentWindowTabs())
        .filter((tab) => groupId === undefined || groupId === tab.groupId)
        .map((tab) => ({ ...tab, windowId }));
    },
    group: async ({ tabIds }) => {
      groupOperations.grouped.push(Array.from(tabIds));
      return groupOperations.grouped.length;
    },
    ungroup: async (tabIds) => {
      groupOperations.ungrouped.push(Array.from(tabIds));
    }
  };
  backgroundSandbox.chrome.tabGroups = {
    get: async (groupId) => ({ id: groupId, windowId: 1, title: '旧分组', color: 'grey' }),
    update: async (groupId, options) => {
      groupOperations.updated.push({ groupId, options });
    }
  };

  const reusedGroupResult = await backgroundSandbox.reconcileCurrentWindowGroups({ minTabsPerGroup: 3 });
  assert.deepStrictEqual(groupOperations.grouped, []);
  assert.deepStrictEqual(groupOperations.ungrouped, [[31], [41]]);
  assert.strictEqual(reusedGroupResult.groupedCount, 0);
  assert.strictEqual(groupOperations.updated[0].groupId, 1);
  assert.strictEqual(groupOperations.updated[0].options.title, 'google');

  groupOperations.grouped = [];
  groupOperations.ungrouped = [];
  groupOperations.updated = [];
  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 24, url: 'https://mail.google.com/inbox', pinned: false, groupId: 10 },
    { id: 25, url: 'https://docs.google.com/document', pinned: false, groupId: 10 },
    { id: 26, url: 'https://github.com/acme/one', pinned: false, groupId: -1 },
    { id: 27, url: 'https://github.com/acme/two', pinned: false, groupId: -1 }
  ];

  const mixedGroupResult = await backgroundSandbox.reconcileCurrentWindowGroups({ minTabsPerGroup: 2 });
  assert.deepStrictEqual(groupOperations.grouped, [[26, 27]]);
  assert.strictEqual(mixedGroupResult.groupedCount, 1);
  assert.deepStrictEqual(groupOperations.updated.map((item) => item.options.color), ['blue', 'green']);

  groupOperations.grouped = [];
  groupOperations.ungrouped = [];
  groupOperations.updated = [];
  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 28, url: 'https://mail.google.com/inbox', pinned: false, groupId: 20 },
    { id: 29, url: 'https://docs.google.com/document', pinned: false, groupId: 20 },
    { id: 30, url: 'https://github.com/acme/one', pinned: false, groupId: 20 },
    { id: 32, url: 'https://github.com/acme/two', pinned: false, groupId: 20 }
  ];

  const splitNativeGroupResult = await backgroundSandbox.reconcileCurrentWindowGroups({ minTabsPerGroup: 2 });
  assert.deepStrictEqual(groupOperations.grouped, [[28, 29], [30, 32]]);
  assert.strictEqual(splitNativeGroupResult.groupedCount, 2);

  groupOperations.grouped = [];
  groupOperations.ungrouped = [];
  groupOperations.updated = [];
  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 61, title: '仓库', url: 'https://github.com/my-org/project-a', pinned: false, groupId: -1 },
    { id: 62, title: '文档', url: 'https://docs.example.com/project-a', pinned: false, groupId: -1 }
  ];

  await backgroundSandbox.reconcileCurrentWindowGroups({
    minTabsPerGroup: 3,
    priorityGroups: [],
    groupRules: [
      {
        id: 'rule-project-a-github',
        name: '项目 A 仓库',
        enabled: true,
        targetGroupKey: 'custom:项目 A',
        targetTitle: '项目 A',
        minTabsPerGroup: 1,
        conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'github.com' }]),
        createdAt: 1,
        updatedAt: 1
      },
      {
        id: 'rule-project-a-doc',
        name: '项目 A 文档',
        enabled: true,
        targetGroupKey: 'custom:项目 A',
        targetTitle: '项目 A',
        minTabsPerGroup: null,
        conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'docs.example.com' }]),
        createdAt: 2,
        updatedAt: 2
      }
    ]
  });
  assert.deepStrictEqual(groupOperations.grouped, [[61, 62]]);
  assert.deepStrictEqual(groupOperations.ungrouped, []);
  assert.strictEqual(groupOperations.updated[0].options.title, '项目 A');

  groupOperations.grouped = [];
  groupOperations.ungrouped = [];
  groupOperations.updated = [];
  backgroundSandbox.queryCurrentWindowTabs = async () => [
    { id: 71, title: '固定冲突', url: 'https://one.foo.net/a', pinned: true, groupId: 7 },
    { id: 72, title: '工作页一', url: 'https://a.foo.com/a', pinned: false, groupId: -1 },
    { id: 73, title: '工作页二', url: 'https://b.foo.com/b', pinned: false, groupId: -1 }
  ];

  await backgroundSandbox.reconcileCurrentWindowGroups({
    minTabsPerGroup: 2,
    priorityGroups: [],
    groupRules: []
  });
  assert.deepStrictEqual(groupOperations.grouped, [[72, 73]]);
  assert.strictEqual(groupOperations.updated[0].options.title, 'foo');

  const storedState = {
    'tabgod.settings': backgroundSandbox.normalizeSettings({
      minTabsPerGroup: 2,
      priorityGroups: [],
      groupRules: []
    })
  };

  backgroundSandbox.chrome.storage = {
    local: {
      get: async (keys) => {
        const result = {};
        keys.forEach((key) => {
          result[key] = storedState[key];
        });
        return result;
      },
      set: async (values) => {
        Object.assign(storedState, values);
      }
    }
  };
  // 规则消息只验证设置写入，不需要真实浏览器标签；空列表可避免整理当前窗口时依赖外部状态。
  backgroundSandbox.queryCurrentWindowTabs = async () => [];
  backgroundSandbox.chrome.tabs = {
    group: async () => {
      throw new Error('规则管理校验不应创建浏览器分组');
    },
    ungroup: async () => {
      throw new Error('规则管理校验不应解散浏览器分组');
    }
  };
  backgroundSandbox.chrome.tabGroups = {
    update: async () => {
      throw new Error('规则管理校验不应更新浏览器分组');
    }
  };

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'create-group-rule'
    }),
    /分组规则不能为空/
  );

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'create-group-rule',
      rule: {
        name: '空目标',
        targetTitle: '',
        conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'github.com' }])
      }
    }),
    /目标分组名不能为空/
  );

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'create-group-rule',
      rule: {
        name: '空条件',
        targetTitle: '空条件',
        conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: '' }])
      }
    }),
    /至少需要一个匹配条件/
  );

  const createdRuleResult = await backgroundSandbox.handleMessage({
    action: 'create-group-rule',
    rule: {
      name: '',
      targetTitle: '项目 A',
      minTabsPerGroup: '',
      conditionTree: {
        type: 'group',
        logic: 'or',
        children: [
          { type: 'condition', field: 'hostname', operator: 'contains', value: 'github.com' },
          { type: 'condition', field: 'hostname', operator: 'contains', value: 'docs.example.com' }
        ]
      }
    }
  });
  assert.strictEqual(createdRuleResult.rule.name, '项目 A');
  assert.strictEqual(createdRuleResult.rule.targetGroupKey, 'custom:项目 A');
  assert.strictEqual(createdRuleResult.rule.minTabsPerGroup, null);
  assert.strictEqual(createdRuleResult.rule.conditionTree.logic, 'or');
  assert.strictEqual(createdRuleResult.rule.conditionTree.children.length, 2);
  assert.strictEqual(createdRuleResult.rule.conditions, undefined);
  assert.strictEqual(createdRuleResult.rule.createdAt, undefined);
  assert.strictEqual(createdRuleResult.rule.updatedAt, undefined);
  assert.strictEqual(createdRuleResult.settings.groupRules.length, 1);

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'update-group-rule',
      ruleId: createdRuleResult.rule.id,
      rule: {
        name: ''
      }
    }),
    /规则名称不能为空/
  );

  const updatedRuleResult = await backgroundSandbox.handleMessage({
    action: 'update-group-rule',
    ruleId: createdRuleResult.rule.id,
    rule: {
      enabled: false,
      minTabsPerGroup: 1,
      targetGroupKey: 'custom:非法改名'
    }
  });
  assert.strictEqual(updatedRuleResult.rule.enabled, false);
  assert.strictEqual(updatedRuleResult.rule.minTabsPerGroup, 1);
  assert.strictEqual(updatedRuleResult.rule.targetGroupKey, 'custom:项目 A');

  const secondRuleResult = await backgroundSandbox.handleMessage({
    action: 'create-group-rule',
    rule: {
      name: '项目 B',
      targetTitle: '项目 B',
      conditionTree: makeConditionTree([{ field: 'hostname', operator: 'contains', value: 'gitlab.com' }])
    }
  });
  assert.deepStrictEqual(
    storedState['tabgod.settings'].groupRules.map((rule) => rule.id),
    [createdRuleResult.rule.id, secondRuleResult.rule.id]
  );

  const moveSecondUpResult = await backgroundSandbox.handleMessage({
    action: 'move-group-rule',
    ruleId: secondRuleResult.rule.id,
    direction: 'up'
  });
  assert.strictEqual(moveSecondUpResult.moved, true);
  assert.deepStrictEqual(
    moveSecondUpResult.settings.groupRules.map((rule) => rule.id),
    [secondRuleResult.rule.id, createdRuleResult.rule.id]
  );

  const moveSecondUpBoundaryResult = await backgroundSandbox.handleMessage({
    action: 'move-group-rule',
    ruleId: secondRuleResult.rule.id,
    direction: 'up'
  });
  assert.strictEqual(moveSecondUpBoundaryResult.moved, false);

  const moveSecondDownResult = await backgroundSandbox.handleMessage({
    action: 'move-group-rule',
    ruleId: secondRuleResult.rule.id,
    direction: 'down'
  });
  assert.strictEqual(moveSecondDownResult.moved, true);
  assert.deepStrictEqual(
    moveSecondDownResult.settings.groupRules.map((rule) => rule.id),
    [createdRuleResult.rule.id, secondRuleResult.rule.id]
  );

  const movedRuleResult = await backgroundSandbox.handleMessage({
    action: 'move-group-rule',
    ruleId: createdRuleResult.rule.id,
    direction: 'up'
  });
  assert.strictEqual(movedRuleResult.moved, false);
  assert.strictEqual(movedRuleResult.settings.groupRules.length, 2);

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'move-group-rule',
      ruleId: 'missing-rule',
      direction: 'up'
    }),
    /没有找到要移动的分组规则/
  );

  await assert.rejects(
    () => backgroundSandbox.handleMessage({
      action: 'delete-group-rule',
      ruleId: 'missing-rule'
    }),
    /没有找到要删除的分组规则/
  );

  const deletedSecondRuleResult = await backgroundSandbox.handleMessage({
    action: 'delete-group-rule',
    ruleId: secondRuleResult.rule.id
  });
  assert.strictEqual(deletedSecondRuleResult.settings.groupRules.length, 1);

  const deletedRuleResult = await backgroundSandbox.handleMessage({
    action: 'delete-group-rule',
    ruleId: createdRuleResult.rule.id
  });
  assert.strictEqual(deletedRuleResult.settings.groupRules.length, 0);

  const addRule = (name, targetTitle, selectedGroupKey) => backgroundSandbox.handleMessage({
    action: 'create-group-rule', selectedGroupKey,
    rule: { name, targetTitle, minTabsPerGroup: 1, conditionTree: makeConditionTree([{ field: 'title', operator: 'equals', value: name }]) }
  });
  const [firstWrite, secondWrite, starWrite] = await Promise.all([
    addRule('家庭文档', '工作'), addRule('同组文档', '工作'),
    backgroundSandbox.handleMessage({ action: 'toggle-priority-group', groupKey: 'custom:工作' })
  ]);
  assert.strictEqual(firstWrite.rule.targetGroupKey, secondWrite.rule.targetGroupKey);
  assert.strictEqual(starWrite.starred, true);
  assert.strictEqual(storedState['tabgod.settings'].groupRules.length, 2);
  assert.strictEqual(storedState['tabgod.settings'].priorityGroups[0].groupKey, 'custom:工作');

  await backgroundSandbox.handleMessage({ action: 'update-group-rule', ruleId: firstWrite.rule.id, rule: { targetTitle: '家庭' } });
  const [newWork, sameHome] = await Promise.all([addRule('公司文档', '工作'), addRule('家庭表格', '家庭')]);
  assert.notStrictEqual(newWork.rule.targetGroupKey, firstWrite.rule.targetGroupKey);
  assert.strictEqual(sameHome.rule.targetGroupKey, firstWrite.rule.targetGroupKey);
  const renamedGroups = backgroundSandbox.buildGroupSummaries(
    ['家庭文档', '公司文档', '家庭表格'].map((title, index) => ({ id: index + 1, index, title, url: 'https://docs.test/' + index })),
    storedState['tabgod.settings']
  );
  assert.deepStrictEqual(Array.from(renamedGroups, (group) => [group.title, group.tabCount, group.starred]), [['家庭', 2, true], ['工作', 1, false]]);
  await backgroundSandbox.handleMessage({ action: 'update-group-rule', ruleId: newWork.rule.id, rule: { enabled: false } });
  assert.strictEqual((await addRule('新工作文档', '工作')).rule.targetGroupKey, newWork.rule.targetGroupKey);

  await backgroundSandbox.handleMessage({ action: 'update-group-rule', ruleId: firstWrite.rule.id, rule: { enabled: false } });
  const savedRuleCount = storedState['tabgod.settings'].groupRules.length;
  await assert.rejects(() => addRule('待选规则', '工作'), (error) => error.code === 'group-selection-required');
  await assert.rejects(() => addRule('过期选择', '工作', 'custom:已删除'), /目标分组已变化/);
  assert.strictEqual(storedState['tabgod.settings'].groupRules.length, savedRuleCount);
  const chosen = await addRule('归入新工作', '工作', newWork.rule.targetGroupKey);
  assert.strictEqual(chosen.rule.targetGroupKey, newWork.rule.targetGroupKey);

  const temporary = await addRule('临时规则', '临时');
  const inactive = await addRule('停用的临时规则', '临时');
  const removeRule = (id) => backgroundSandbox.handleMessage({ action: 'delete-group-rule', ruleId: id });
  const starredKeys = () => Array.from(storedState['tabgod.settings'].priorityGroups, (group) => group.groupKey);
  await backgroundSandbox.handleMessage({ action: 'toggle-priority-group', groupKey: temporary.rule.targetGroupKey });
  await backgroundSandbox.handleMessage({ action: 'update-group-rule', ruleId: inactive.rule.id, rule: { enabled: false } });
  await removeRule(temporary.rule.id);
  assert.ok(starredKeys().includes('custom:临时'), '停用的规则仍保有分组和星标');
  await removeRule(inactive.rule.id);
  assert.ok(!starredKeys().includes('custom:临时'));
  await assert.rejects(() => backgroundSandbox.handleMessage({ action: 'toggle-priority-group', groupKey: 'custom:临时' }), /已不存在/);
  storedState['tabgod.settings'].priorityGroups.push({ groupKey: 'custom:已删除' }, { groupKey: 'domain.test' });
  assert.strictEqual((await addRule('重建规则', '已删除')).rule.targetGroupKey, 'custom:已删除');
  assert.ok(!starredKeys().includes('custom:已删除'), '旧星标不可传给重建的同名分组');
  assert.ok(starredKeys().includes('domain.test'), '主域名星标无需自定义规则');

  const originalSettingsWrite = backgroundSandbox.chrome.storage.local.set;
  backgroundSandbox.chrome.storage.local.set = async () => {
    backgroundSandbox.chrome.storage.local.set = originalSettingsWrite;
    throw new Error('模拟写入失败');
  };
  const [failedSave, followingSave] = await Promise.allSettled([addRule('失败规则', '失败'), addRule('后续规则', '后续')]);
  assert.strictEqual(failedSave.status, 'rejected');
  assert.match(failedSave.reason.message, /模拟写入失败/);
  assert.strictEqual(followingSave.status, 'fulfilled');
  assert.ok(storedState['tabgod.settings'].groupRules.some((rule) => rule.name === '后续规则'));
  assert.ok(!storedState['tabgod.settings'].groupRules.some((rule) => rule.name === '失败规则'));

  const updateSettingsStoredState = {
    'tabgod.settings': backgroundSandbox.normalizeSettings({
      minTabsPerGroup: 3,
      priorityGroups: [],
      groupRules: []
    })
  };
  const updateSettingsOperations = {
    grouped: [],
    ungrouped: [],
    updated: []
  };
  let focusedThresholdWindow = 7;
  backgroundSandbox.chrome.windows.getCurrent = async () => ({ id: focusedThresholdWindow });

  backgroundSandbox.chrome.storage = {
    local: {
      get: async (keys) => {
        const result = {};
        keys.forEach((key) => {
          result[key] = updateSettingsStoredState[key];
        });
        return result;
      },
      set: async (values) => {
        Object.assign(updateSettingsStoredState, values);
        focusedThresholdWindow = 12;
      }
    }
  };
  backgroundSandbox.chrome.tabs = {
    query: async ({ windowId }) => {
      assert.strictEqual(windowId, 7);
      return [{ id: 1001, title: '项目一', url: 'https://solo.example.com/a', windowId, pinned: false, groupId: -1 }];
    },
    group: async ({ tabIds }) => {
      updateSettingsOperations.grouped.push(Array.from(tabIds));
      return 100;
    },
    ungroup: async (tabIds) => {
      updateSettingsOperations.ungrouped.push(Array.from(tabIds));
    }
  };
  backgroundSandbox.chrome.tabGroups = {
    query: async () => [],
    get: async (id) => ({ id, windowId: 7, title: '', color: 'grey' }),
    update: async (groupId, options) => {
      updateSettingsOperations.updated.push({ groupId, options });
    }
  };

  const updateSettingsResult = await backgroundSandbox.handleMessage({
    action: 'update-settings',
    settings: {
      minTabsPerGroup: 1
    }
  });
  assert.strictEqual(updateSettingsResult.settings.minTabsPerGroup, 1);
  assert.strictEqual(updateSettingsStoredState['tabgod.settings'].minTabsPerGroup, 1);
  assert.deepStrictEqual(updateSettingsOperations.grouped, [[1001]]);

  const thresholdInput = popupSandbox.document.getElementById('minTabsPerGroupInput');
  const thresholdStatus = popupSandbox.document.getElementById('statusText');
  const previousSendMessage = popupSandbox.sendMessage;
  const previousLoadState = popupSandbox.loadState;
  const previousThresholdWindow = vm.runInContext('state.currentWindowId', popupSandbox);
  try {
    vm.runInContext('state.currentWindowId = 7;', popupSandbox);
    popupSandbox.sendMessage = (action, payload) => {
      assert.strictEqual(payload.windowId, 7);
      return backgroundSandbox.handleMessage({ action, ...payload });
    };
    popupSandbox.loadState = async () => {};
    backgroundSandbox.chrome.tabs.group = async () => {
      throw new Error('创建分组失败');
    };
    thresholdInput.value = '1';
    await popupSandbox.saveGroupThreshold();
    assert.strictEqual(thresholdStatus.textContent, '已保存分组阈值：至少 1 个标签，1 处分组调整失败');

    backgroundSandbox.chrome.tabs.query = async () => {
      throw new Error('窗口已关闭');
    };
    thresholdInput.value = '3';
    await popupSandbox.saveGroupThreshold();
    assert.strictEqual(updateSettingsStoredState['tabgod.settings'].minTabsPerGroup, 3);
    assert.strictEqual(thresholdStatus.textContent, '已保存分组阈值：至少 3 个标签，当前窗口分组未完成：窗口已关闭');
  } finally {
    vm.runInContext(`state.currentWindowId = ${previousThresholdWindow};`, popupSandbox);
    popupSandbox.sendMessage = previousSendMessage;
    popupSandbox.loadState = previousLoadState;
  }
}

runAsyncChecks()
  .then(() => {
    console.log('插件文件校验通过');
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
