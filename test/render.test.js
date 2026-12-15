import assert from 'node:assert/strict'
import test from 'node:test'

function fakeReact() {
  const createElement = (type, props, ...children) => ({
    type,
    props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) },
  })
  return {
    createElement,
    Fragment: 'fragment',
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useRef: (value) => ({ current: value }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
  }
}

function render(node) {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(render).join('')
  if (typeof node.type === 'function') return render(node.type({ ...node.props, children: node.props.children }))
  const children = node.props?.children
  return `<${node.type}>${Array.isArray(children) ? children.map(render).join('') : render(children)}</${node.type}>`
}

test('client registers a main panel and a sidebar icon that both render', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }

  const React = fakeReact()
  await import('../lib/client.js')
  globalThis.__taskHubBundle = captured
  assert.ok(captured, 'client bundle was not registered')
  assert.equal(captured.id, 'dsh-zentao-hub')

  const client = captured.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })

  const registered = []
  const ctx = {
    effect: (fn) => {
      fn()
    },
    on: () => {},
    get: () => undefined,
    locale: {
      register: () => {},
      bind: () => (key) => key,
    },
    slots: {
      inject: (_slot, register) => register(),
      register: (spec, component) => {
        registered.push({ spec, component })
        return () => {}
      },
    },
  }
  client.apply(ctx)

  const main = registered.find((entry) => entry.spec.name === 'main')
  const icon = registered.find((entry) => entry.spec.name === 'sidebar.panellist')
  assert.ok(main, 'main panel not registered')
  assert.equal(main.spec.key, 'zentao')
  assert.ok(icon, 'sidebar icon not registered')
  assert.equal(icon.spec.order, 25)

  const markup = render(main.component({ t: (key) => key, openSession: () => {} }))
  assert.match(markup, /title/)
  assert.match(markup, /subtitle/)
  assert.match(markup, /settings/)
  // One source only: there is no TAPD/ZenTao switch any more.
  const sources = expand(main.component({ t: (key) => key, openSession: () => {} }))
    .find((node) => node.props?.className === 'tt-tabs tt-sources')
  assert.equal(sources, undefined)

  const iconMarkup = render(icon.component({ size: 20, active: false }))
  assert.match(iconMarkup, /svg/)

  const { buildGroups, StoryRow } = client.__test
  const groups = buildGroups(
    [
      { id: '1', name: 'old', iterationName: '迭代A' },
      { id: '2', name: 'none', iterationName: '' },
      { id: '3', name: 'new', iterationName: '迭代B' },
    ],
    [
      { name: '迭代B', startdate: '2026-11-12', enddate: '2026-11-18' },
      { name: '迭代A', startdate: '2026-01-01', enddate: '2026-01-07' },
    ],
  )
  assert.deepEqual(groups.map((group) => group.name), ['迭代B', '迭代A', ''])
  assert.deepEqual(groups[0].range, ['2026-11-12', '2026-11-18'])

  const rowNode = StoryRow({
    t: (key) => key,
    story: {
      id: 'story-31',
      shortId: '#31',
      kind: 'task',
      name: '后端-卡航合单',
      vStatus: '进行中',
      owner: '王如涛',
      url: 'https://z.example.com/task-view-31.html',
      priorityLabel: 'P1',
      created: '2026-11-20 10:00:00',
    },
    onDispatch: () => {},
    onOpen: () => {},
  })
  const rowMarkup = render(rowNode)
  assert.match(rowMarkup, /#31/)
  assert.match(rowMarkup, /进行中/)
  assert.match(rowMarkup, /P1/)
  assert.match(rowMarkup, /createdAt 2026-11-20/)
  const rowNodes = expand(rowNode)
  assert.ok(rowNodes.some((node) => String(node.props?.className ?? '').includes('tt-prio tt-prio-p1')))
  const rowTitle = rowNodes.find((node) => node.type === 'a')
  assert.match(rowTitle.props.className, /tt-story-title-link/)
  assert.match(render(rowTitle), /<svg>/)
  assert.equal(rowNode.props.className, 'tt-srow')
  const cells = rowNode.props.children.filter(Boolean)
  assert.equal(cells.length, 5)
  assert.equal(cells[0].props.className, 'tt-sid')
  assert.ok(rowMarkup.indexOf('#31') < rowMarkup.indexOf('后端-卡航合单'), 'id cell precedes the title')

  const completeRow = render(
    StoryRow({
      t: (key) => key,
      story: {
        id: 'story-41',
        name: '前端-SKU管理新增型号字段',
        dispatch: { sessionId: 'session-old', draft: { text: '正文', detailsLoaded: true }, attachments: [], images: [] },
      },
      onDispatch: () => {},
      onOpen: () => {},
      onBackfill: () => {},
      backfilling: '',
    }),
  )
  assert.match(completeRow, /openShort/)
  assert.doesNotMatch(completeRow, /backfill/)
  assert.doesNotMatch(completeRow, /refreshDraft/)

  const carriedRow = render(
    StoryRow({
      t: (key) => key,
      story: {
        id: '1168200255001004331',
        name: '前端-SKU管理新增型号字段',
        dispatch: { sessionId: 'session-old', attachments: [{ name: '原型.html' }], images: [] },
      },
      onDispatch: () => {},
      onOpen: () => {},
      onBackfill: () => {},
      backfilling: '',
    }),
  )
  assert.doesNotMatch(carriedRow, /backfill/)
  const oldZentaoRow = render(StoryRow({
    t: (key) => key,
    story: {
      id: 'story-1',
      source: 'zentao',
      name: '旧草稿',
      dispatch: { sessionId: 'session-old', draft: { text: '需求正文' } },
    },
    onOpen: () => {},
    onBackfill: () => {},
  }))
  assert.match(oldZentaoRow, /refreshDraft/)
})

test('opening a session resolves the service per click and explains failures', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  const React = fakeReact()
  await import('../lib/client.js')
  const client = (captured ?? globalThis.__taskHubBundle).factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected module: ${name}`)
  })

  const registered = []
  // Mirrors the dynamic Client ctx facade: reading an undeclared service
  // property throws (the real guard also reports a failure), so a lookup that
  // starts with `ctx.uiWorkspace` never reaches `ctx.get()`.
  const makeCtx = (services) => {
    const target = {
      effect: (fn) => {
        fn()
      },
      on: () => {},
      get: (name) => services[name],
      locale: { register: () => {}, bind: () => (key) => key },
      slots: {
        inject: (_slot, register) => register(),
        register: (spec, component) => {
          registered.push({ spec, component })
          return () => {}
        },
      },
    }
    return new Proxy(target, {
      get(object, prop) {
        if (typeof prop === 'string' && !(prop in object)) {
          throw new Error(`service "${prop}" is not declared by your plugin`)
        }
        return Reflect.get(object, prop)
      },
    })
  }

  // No ui-workspace at apply time: the click must report the missing service.
  registered.length = 0
  client.apply(makeCtx({}))
  const missing = registered.find((entry) => entry.spec.name === 'main').spec.inject()
  assert.deepEqual(await missing.openSession('session-1'), { ok: false, reason: 'service' })

  // A service that registers after apply() must still be picked up per click.
  const opened = []
  const archived = []
  const late = {}
  registered.length = 0
  client.apply(makeCtx(late))
  const lazy = registered.find((entry) => entry.spec.name === 'main').spec.inject()
  late.workspaces = { list: { getSnapshot: () => ({ archivedSessionIds: ['session-old'] }) } }
  late.uiWorkspace = {
    openSession: (id) => opened.push(id),
    unarchiveSession: async (id) => archived.push(id),
  }
  assert.deepEqual(await lazy.openSession('session-new'), { ok: true })
  assert.deepEqual(await lazy.openSession('session-old'), { ok: true })
  assert.deepEqual(opened, ['session-new', 'session-old'])
  assert.deepEqual(archived, ['session-old'])
  assert.deepEqual(await lazy.openSession(''), { ok: false, reason: 'missing' })

  let blank = true
  const initialized = []
  late.sessions = { binding: () => ({ session: { getSnapshot: () => ({ blank }) } }) }
  late.conversation = {
    input: {
      requestDraftInitialization: (_, options) => {
        initialized.push(options)
        return 'applied'
      },
    },
  }
  const record = { sessionId: 'session-new', draft: { text: '需求正文', assets: [] } }
  assert.equal((await lazy.prepareDraft(record)).applied, 'applied')
  blank = false
  assert.equal((await lazy.prepareDraft(record)).alreadyStarted, true)
  assert.deepEqual(initialized, [{ prompt: '需求正文', whenDraftExists: 'keep' }])
  assert.equal((await lazy.prepareDraft({ ...record, continuation: true })).applied, 'applied')
  assert.deepEqual(initialized.at(-1), { prompt: '需求正文', whenDraftExists: 'keep' })
  assert.deepEqual(opened.slice(-2), ['session-new', 'session-new'])

  // Draft attachments: the composer's createDrafts now takes uploadImages,
  // and this root Session accepts staged image uploads.
  const createCalls = []
  const addedIds = []
  late.conversation.input.shellFor = () => ({
    snapshot: { draft: '需求正文', draftRev: 3, attachmentIds: [] },
    addAttachments: (ids) => {
      addedIds.push(ids)
      return true
    },
  })
  late.conversation.createDrafts = (sessionId, files, uploadImages) => {
    createCalls.push({ sessionId, uploadImages, names: files.map((file) => file.name) })
    return files.map((_, index) => ({ id: 'draft-' + index }))
  }
  blank = true
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3]), {
    headers: { 'content-type': 'image/png' },
  })
  try {
    const attached = await lazy.prepareDraft({
      sessionId: 'session-new',
      draft: {
        draftId: 'draft-1',
        text: '需求正文',
        assets: [{ index: 0, name: 'spec.png', mediaType: 'image/png' }],
      },
    })
    assert.equal(attached.applied, 'applied')
    assert.equal(attached.attachments, 1)
    assert.deepEqual(createCalls, [{ sessionId: 'session-new', uploadImages: true, names: ['spec.png'] }])
    assert.deepEqual(addedIds, [['draft-0']])
  } finally {
    globalThis.fetch = originalFetch
  }
})

function expand(node, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) expand(child, out)
    return out
  }
  out.push(node)
  if (typeof node.type === 'function') expand(node.type({ ...node.props }), out)
  else expand(node.props?.children, out)
  return out
}

test('dispatching a ZenTao business requirement preserves its type in the API request', async (testContext) => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const story = { source: 'zentao', kind: 'story', requirementType: 'epic', id: 'story-3', shortId: '#3', name: '测试业务需求' }
  const values = [null, {
    stories: [story],
    statusOptions: ['研发中', '测试中', '已发布'],
  }, false]
  let cursor = 0
  const React = fakeReact()
  React.useState = (initial) => {
    const index = cursor++
    if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial
    return [values[index], (next) => { values[index] = typeof next === 'function' ? next(values[index]) : next }]
  }
  let Panel
  const bundle = captured ?? globalThis.__taskHubBundle
  bundle.factory(() => React).apply({
    effect: (fn) => fn(),
    locale: { register: () => {}, bind: () => (key) => key },
    slots: { inject: (_, fn) => fn(), register: (spec, component) => { if (spec.name === 'main') Panel = component } },
  })
  const nodes = () => {
    cursor = 0
    return expand(Panel({ t: (key) => key }))
  }
  const button = (label) => nodes().find((node) => node.type === 'button' && node.props.children === label)
  const board = () => nodes().find((node) => String(node.props?.className ?? '').split(' ').includes('tt-board'))
  // One status group renders as an auto-fill card grid instead of a single
  // 1900px-wide column; list and board are both offered as view modes.
  assert.match(board().props.className, /\btt-board-single\b/)
  assert.ok(button('listView'))
  assert.ok(button('boardView'))
  button('listView').props.onClick()
  assert.equal(board(), undefined)
  assert.ok(nodes().some((node) => node.props?.className === 'tt-list'))
  assert.match(button('listView').props.className, /\btt-tab-on\b/)
  button('boardView').props.onClick()
  assert.match(board().props.className, /\btt-board-single\b/)
  // Configured statuses order the columns, but empty columns are not shown.
  const groupHeading = () => nodes().find((node) => node.type === 'h2')
  assert.equal(groupHeading().props.children[0], 'unknownStatus')
  assert.equal(nodes().some((node) => node.type === 'h2' && node.props.children[0] === '已发布'), false)
  const allTab = nodes().find((node) => node.type === 'button' && node.props.children?.[0] === 'filterAll')
  allTab.props.onClick()
  assert.equal(groupHeading().props.children[1].props.children, 1)
  const searchControl = () => nodes().find((node) => node.props?.className === 'tt-search-control')
  const searchInput = () => expand(searchControl()).find((node) => node.type === 'input')
  assert.equal(searchInput(), undefined)
  expand(searchControl()).find((node) => node.type === 'button').props.onClick()
  assert.equal(searchInput().props.autoFocus, true)
  searchInput().props.onChange({ target: { value: '没有匹配的任务' } })
  assert.equal(button('dispatch'), undefined)
  assert.equal(groupHeading(), undefined)
  searchInput().props.onKeyDown({ key: 'Escape', preventDefault() {} })
  assert.equal(searchInput(), undefined)
  button('dispatch').props.onClick()
  const dialog = nodes()
  assert.equal(dialog.find((node) => node.props?.className === 'tt-chip tt-chip-id').props.children, '#3')
  dialog.find((node) => node.props?.className === 'tt-input tt-input-key').props.onChange({ target: { value: 'issue_3' } })
  let request
  testContext.mock.method(globalThis, 'fetch', async (url, init) => {
    request = { url, body: JSON.parse(init.body) }
    return Response.json({ ok: true, value: {} })
  })
  button('dispatchConfirm').props.onClick()
  assert.equal(request.url, '/api/zentao/dispatch')
  assert.deepEqual(request.body.story, story)
})

test('the ZenTao picker supports multiple checkboxes and keeps scope IDs separate', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { SettingsModal } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test
  let draft = {
    zentao: { baseUrl: 'https://z.example.com', apiVersion: 'v1', scope: 'product', containerIdsText: '1', containerNames: { 1: 'TMS1.0' } },
  }
  const settings = () => expand(SettingsModal({
    t: (key) => key,
    draft,
    setDraft: (next) => { draft = next },
    zentaoCatalog: [
      { kind: 'product', id: '1', name: 'TMS1.0' },
      { kind: 'project', id: '1', name: 'TMS1.0' },
      { kind: 'project', id: '2', name: 'TMS2.0' },
    ],
  }))
  const rows = () => settings().filter((node) => node.props?.className === 'tt-proj-row')
  assert.equal(settings().find((node) => node.props?.label === 'provider'), undefined)
  const transport = settings().find((node) => node.props?.label === 'zentaoTransport')
  assert.equal(transport.props.children.props.value, 'v1')
  transport.props.children.props.onChange({ target: { value: 'v2' } })
  assert.equal(draft.zentao.transport, 'v2')
  // v2 adds the server-side 地盘 switch; the container picker stays available.
  const myWork = settings().find((node) => node.type === 'label' && node.props?.className === 'tt-check')
  assert.ok(myWork, 'the 地盘 switch should appear for v2')
  assert.deepEqual(rows().map((row) => row.props.key), ['product:1'])

  // The CLI channel owns its login and drops the container picker entirely.
  transport.props.children.props.onChange({ target: { value: 'cli' } })
  assert.equal(draft.zentao.transport, 'cli')
  const cliBin = settings().find((node) => node.props?.label === 'zentaoCliBin')
  assert.ok(cliBin, 'the CLI shows a binary path field')
  cliBin.props.children.props.onChange({ target: { value: 'npx zentao-cli' } })
  assert.equal(draft.zentao.cliBin, 'npx zentao-cli')
  assert.deepEqual(rows(), [])
  transport.props.children.props.onChange({ target: { value: 'v1' } })
  assert.deepEqual(rows().map((row) => row.props.key), ['product:1'])
  assert.equal(rows()[0].props.children[0].props.checked, true)

  const scope = settings().find((node) => node.props?.label === 'zentaoScope')
  scope.props.children.props.onChange({ target: { value: 'project' } })
  assert.equal(draft.zentao.containerIdsText, '')
  assert.deepEqual(draft.zentao.containerNames, {})
  assert.deepEqual(rows().map((row) => row.props.key), ['project:1', 'project:2'])
  assert.equal(rows()[0].props.children[0].props.checked, false)
  const checkbox = (index) => rows()[index].props.children[0].props
  assert.equal(checkbox(0).type, 'checkbox')
  checkbox(0).onChange()
  checkbox(1).onChange()
  assert.equal(draft.zentao.containerIdsText, '1, 2')
  assert.deepEqual([checkbox(0).checked, checkbox(1).checked], [true, true])
  checkbox(0).onChange()
  assert.equal(draft.zentao.containerIdsText, '2')
  const bugScope = settings().find((node) => node.props?.label === 'zentaoScope')
  bugScope.props.children.props.onChange({ target: { value: 'bug' } })
  assert.equal(draft.zentao.scope, 'bug')
  // 产品缺陷 still reads products, so the product list stays selectable.
  assert.deepEqual(rows().map((row) => row.props.key), ['product:1'])
  assert.equal(settings().find((node) => node.props?.label === 'zentaoProductId').props.hint, 'zentaoContainerHint')
  settings().find((node) => node.props?.label === 'zentaoScope').props.children.props.onChange({ target: { value: 'project' } })

  const manual = settings().find((node) => node.props?.label === 'zentaoProjectId')
  manual.props.children.props.onChange({ target: { value: '1，3, 3' } })
  assert.deepEqual([checkbox(0).checked, checkbox(1).checked, checkbox(2).checked], [true, false, true])
})

test('the dispatch dialog treats the branch name as the one field to fill', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const client = (captured ?? globalThis.__taskHubBundle).factory((name) => {
    if (name === 'react') return fakeReact()
    throw new Error(`unexpected module: ${name}`)
  })
  const { DispatchModal } = client.__test

  const form = {
    mode: 'workspace',
    workspaceId: 'w1',
    workspacePath: '/tmp/repo',
    baseBranch: 'master',
    useWorktree: false,
    smartCheckout: true,
    prompt: '',
    branchName: '',
  }
  const modal = DispatchModal({
    t: (key) => key,
    story: { id: '1004328', name: '后端-客户端上传文件类型为“报关资料”' },
    boot: { workspaces: [{ id: 'w1', title: 'TMS2.0', path: '/Users/spring/TMS2.0' }] },
    form,
    setForm: () => {},
    onSubmit: () => {},
    onClose: () => {},
    busy: false,
    error: null,
  })
  const nodes = expand(modal)

  const keyField = nodes.find((node) => node.props?.className === 'tt-field tt-field-key')
  assert.ok(keyField, 'branch field must use the accented block')

  const label = keyField.props.children[0]
  assert.equal(label.props.className, 'tt-label tt-label-key')
  assert.equal(label.props.children[0], 'dispatchBranch')
  assert.equal(label.props.children[1].props.className, 'tt-label-badge')
  assert.equal(label.props.children[1].props.children, 'dispatchBranchRequiredTag')

  const input = keyField.props.children[1]
  assert.equal(input.props.className, 'tt-input tt-input-key')
  assert.equal(input.props.autoFocus, true)
  assert.equal(input.props.value, '')

  // Only the branch field is accented; the target/base/prompt fields stay plain.
  assert.equal(nodes.filter((node) => node.props?.className === 'tt-field tt-field-key').length, 1)
  assert.ok(
    nodes.indexOf(keyField) < nodes.findIndex((node) => node.props?.className === 'tt-select'),
    'branch name must come before the workspace picker',
  )

  // Submitting with an empty branch paints the input itself, not just the footer error.
  const invalid = DispatchModal({
    t: (key) => key,
    story: { id: '1004328', name: 'x' },
    boot: { workspaces: [] },
    form,
    setForm: () => {},
    onSubmit: () => {},
    onClose: () => {},
    busy: false,
    error: { message: 'dispatchBranchRequired', code: 'dispatch/missing-branch' },
  })
  const invalidInput = expand(invalid).find((node) => node.type === 'input')
  assert.equal(invalidInput.props.className, 'tt-input tt-input-key tt-input-invalid')

  const plainField = client.__test.Field({ label: 'plain', children: null })
  assert.equal(plainField.props.className, 'tt-field')
  assert.equal(plainField.props.children[0].props.className, 'tt-label')
  // An ordinary field has no accent dot and no badge.
  assert.equal(plainField.props.children[0].props.children[0], 'plain')
  assert.equal(plainField.props.children[0].props.children[1], null)
})

test('the board groups source status labels and searches parent IDs and application', async () => {
  const { filterStories, groupByStatus } = globalThis.__taskHubBundle.factory(() => fakeReact()).__test
  const stories = [
    { id: '1', source: 'tapd', projectId: '12', name: '订单导出', rootShortId: '100427', vStatus: '已上线', app: '操作端、客户端' },
    { id: '2', source: 'zentao', projectId: '12', name: '合单同步', vStatus: '进行中' },
  ]
  const zentaoStory = { source: 'zentao', kind: 'story', status: 'active', vStatus: '进行中' }
  const developing = { ...zentaoStory, id: '3', stageLabel: '研发中' }
  const testing = { ...zentaoStory, id: '4', stageLabel: '测试中' }
  const closed = { ...developing, id: '5', status: 'closed', vStatus: '已关闭', completed: true }
  const groups = groupByStatus([...stories, developing, testing, closed], '未知', ['已上线', '待发布(测试通过)'])
  assert.deepEqual(groups.map(({ name, stories }) => [name, stories.length]), [
    ['已上线', 1], ['进行中', 1], ['研发中', 1], ['测试中', 1], ['已关闭', 1],
  ])
  // Known statuses follow ZenTao's workflow order even when the data arrives
  // in another order, and empty statuses do not become zero-count columns.
  const ordered = groupByStatus(
    [{ id: 'a', vStatus: '已关闭' }, { id: 'b', vStatus: '已完成' }, { id: 'c', vStatus: '未开始' }, { id: 'd', vStatus: '进行中' }],
    '未知',
    ['未开始', '进行中', '已完成', '已关闭'],
  )
  assert.deepEqual(ordered.map((group) => group.name), ['未开始', '进行中', '已完成', '已关闭'])
  assert.equal(groupByStatus([{ id: 'e', vStatus: '某未知状态' }], '未知', ['未开始', '进行中']).length, 1)
  assert.deepEqual(filterStories(stories, '#100427 导出', 'tapd:12', '客户端'), [stories[0]])
  assert.deepEqual(filterStories(stories, '', 'zentao:12', ''), [stories[1]])
})

test('continuing a linked conversation hides checkout fields and keeps historical conversations selectable', () => {
  const { DispatchModal } = globalThis.__taskHubBundle.factory(() => fakeReact()).__test
  const nodes = expand(DispatchModal({
    t: (key) => key,
    story: {
      id: 'story-3', name: '业务需求',
      dispatch: {
        sessionId: 'recent', branch: 'feature/recent',
        previousSessions: [{ sessionId: 'older', branch: 'feature/older' }],
      },
    },
    form: { conversation: 'existing', sessionId: 'older', prompt: '' },
  }))
  assert.ok(nodes.some((node) => node.type === 'button' && node.props.children === 'newConversation'))
  assert.ok(nodes.some((node) => node.type === 'button' && node.props.children === 'prepareExisting'))
  assert.equal(nodes.filter((node) => node.type === 'option').map((node) => node.props.value).join(','), 'recent,older')
  assert.ok(!nodes.some((node) => node.props?.className === 'tt-input tt-input-key'))
})

test('a new conversation on a dispatched task shows the saved branch and skips checkout fields', () => {
  const { DispatchModal } = globalThis.__taskHubBundle.factory(() => fakeReact()).__test
  const modal = DispatchModal({
    t: (key) => key,
    story: {
      id: 'story-3', name: '业务需求',
      dispatch: { sessionId: 'recent', branch: 'feature/original', worktreePath: '/tmp/worktree' },
    },
    form: { conversation: 'new', prompt: '' },
  })
  const nodes = expand(modal)
  assert.ok(nodes.some((node) => node.type === 'button' && node.props.children === 'prepareNew'))
  assert.ok(nodes.some((node) => node.type === 'code' && node.props.children === 'feature/original'))
  assert.ok(nodes.some((node) => node.props?.className === 'tt-modal tt-modal-compact'))
  const checkout = nodes.find((node) => node.props?.className === 'tt-dispatch-checkout')
  assert.equal(checkout.props.title, '/tmp/worktree')
  const extra = nodes.find((node) => node.type === 'details')
  assert.equal(extra.props.open, undefined)
  assert.ok(!nodes.some((node) => node.type === 'input' || node.type === 'select'))
})

test('custom modal overlay excludes itself from the Desktop window drag region', () => {
  const { DispatchModal } = globalThis.__taskHubBundle.factory(() => fakeReact()).__test
  const nodes = expand(DispatchModal({
    t: (key) => key,
    story: { id: 'story-3', name: '业务需求' },
    form: { conversation: 'new', prompt: '' },
  }))
  const overlay = nodes.find((node) => node.props?.className === 'tt-overlay')
  assert.ok(overlay, 'the modal should render its overlay')
  assert.ok('data-window-drag-exclude' in overlay.props)
})

test('the sidebar icon stays a glyph and the count lives in the label', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const client = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact())
  const registered = []
  client.apply({
    effect: (fn) => fn(),
    on: () => () => {},
    get: () => undefined,
    locale: { register: () => {}, bind: () => (key) => key },
    slots: {
      inject: (_slot, fn) => fn(),
      register: (spec, component) => {
        registered.push({ spec, component })
        return () => {}
      },
    },
  })
  const icon = registered.find((entry) => entry.spec.name === 'sidebar.panellist')
  assert.ok(icon, 'sidebar icon not registered')
  // No injected hooks any more: nothing is drawn on the glyph.
  assert.equal(icon.spec.inject, undefined)

  const glyph = render(icon.component({ size: 16, active: false }))
  // Same mark as icon.svg: an open circle plus the check, nothing else.
  assert.equal(glyph, '<span><svg><circle></circle><path></path></svg></span>')
  assert.doesNotMatch(glyph, /<rect>/, 'the old document glyph is gone')
  // An active panel looks the same: the number is not on the icon at all.
  assert.equal(
    render(icon.component({ size: 16, active: true })),
    '<span><svg><circle></circle><path></path></svg></span>',
  )

  // ... it is in the label, which the sidebar re-reads on every projection.
  const { badgeStore } = client.__test
  assert.equal(icon.spec.label(), 'nav')
  badgeStore.set({ open: 3, byKind: { task: 3, bug: 0, story: 0 } })
  assert.equal(icon.spec.label(), 'nav (3)')
  badgeStore.set({ open: 0, byKind: { task: 0, bug: 0, story: 0 } })
  assert.equal(icon.spec.label(), 'nav')
})
test('the bug matrix groups 严重程度 × 状态 and keeps strays reachable', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { bugMatrix } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test

  const items = [
    { id: 'bug-1', severity: 'P1', status: 'active' },
    { id: 'bug-2', severity: 'P1', status: 'active' },
    { id: 'bug-3', severity: 'P2', status: 'resolved' },
    { id: 'bug-4', severity: 'P2', status: 'closed' },
    { id: 'bug-5', severity: '', status: 'active' },
    { id: 'bug-6', severity: 'P3', status: 'weird' },
  ]
  const matrix = bugMatrix(items)
  assert.deepEqual(matrix.statuses.map((status) => status.key), ['active', 'resolved', 'closed'])
  assert.deepEqual(matrix.rows.map((row) => row.key), ['P1', 'P2', 'P3', 'P4', ''])

  const cell = (severity, status) =>
    matrix.rows.find((row) => row.key === severity).cells.find((entry) => entry.key === status).items
  assert.equal(cell('P1', 'active').length, 2)
  assert.equal(cell('P2', 'resolved').length, 1)
  assert.equal(cell('P4', 'active').length, 0)
  assert.equal(cell('', 'active').length, 1)
  // A status outside the three columns must not vanish from the board.
  assert.deepEqual(matrix.stray.map((item) => item.id), ['bug-6'])
})

test('write actions follow the item state and keep one primary action', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { TaskActions, actionPlan, actionsFor } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test
  const t = (key) => key
  const onWrite = () => {}

  // Tasks move wait -> doing -> done/closed; 「关闭」 is always last.
  assert.deepEqual(actionsFor({ kind: 'task', status: 'wait' }), ['start', 'finish', 'assign', 'close'])
  assert.deepEqual(actionsFor({ kind: 'task', status: 'doing' }), ['finish', 'assign', 'close'])
  assert.deepEqual(actionsFor({ kind: 'task', status: 'done' }), ['activate', 'assign', 'close'])
  assert.deepEqual(actionsFor({ kind: 'task', status: 'closed', completed: true }), ['activate', 'assign'])
  // Bugs keep 「解决」 first; 「确认」 only until the bug has been confirmed.
  assert.deepEqual(actionsFor({ kind: 'bug', status: 'active' }), ['resolve', 'confirm', 'assign', 'close'])
  assert.deepEqual(actionsFor({ kind: 'bug', status: 'active', confirmed: true }), ['resolve', 'assign', 'close'])
  assert.deepEqual(actionsFor({ kind: 'bug', status: 'resolved', resolved: true }), ['close', 'activate', 'assign'])
  assert.deepEqual(actionsFor({ kind: 'bug', status: 'closed', completed: true }), ['activate', 'assign'])
  assert.deepEqual(actionsFor({ kind: 'story', requirementType: 'story' }), [])

  // While an item is unstarted dispatch leads and every state change is tucked
  // away; once under way the first state action is promoted instead.
  assert.deepEqual(actionPlan({ kind: 'story', requirementType: 'story' }, onWrite, true), { primary: '', more: [] })
  assert.deepEqual(actionPlan({ kind: 'task', status: 'wait' }, onWrite, true), { primary: '', more: ['start', 'finish', 'assign', 'close'] })
  assert.deepEqual(actionPlan({ kind: 'task', status: 'doing' }, onWrite, false), { primary: 'finish', more: ['assign', 'close'] })
  assert.deepEqual(actionPlan({ kind: 'task', status: 'done' }, onWrite, false), { primary: 'activate', more: ['assign', 'close'] })
  assert.deepEqual(actionPlan({ kind: 'task', status: 'doing' }, undefined, false), { primary: '', more: [] })

  const buttonsOf = (node) => expand(node).filter((entry) => entry.type === 'button')
  const labelsOf = (node) => buttonsOf(node).map((entry) => entry.props.children)
  const moreButtonOf = (node) => buttonsOf(node).find((entry) => /\btt-more-btn\b/.test(String(entry.props.className ?? '')))
  const actionsOf = (story) => TaskActions({ story, t, onDispatch: () => {}, onWrite: () => {} })

  // Wait: dispatch is the only blue button; start/finish/assign/close live in 更多.
  const waiting = actionsOf({ id: 'task-1', kind: 'task', status: 'wait' })
  assert.deepEqual(labelsOf(waiting), ['dispatch', 'more'])
  let buttons = buttonsOf(waiting)
  assert.match(buttons[0].props.className, /tt-btn-primary/)
  assert.match(buttons[1].props.className, /\btt-more-btn\b/)
  assert.equal(buttons[1].props['aria-expanded'], 'false')
  assert.doesNotMatch(render(waiting), /action_start/)

  // Doing: the state transition is primary, dispatch is secondary.
  const doing = actionsOf({ id: 'task-2', kind: 'task', status: 'doing' })
  buttons = buttonsOf(doing)
  assert.deepEqual(buttons.map((entry) => entry.props.children), ['action_finish', 'dispatch', 'more'])
  assert.match(buttons[0].props.className, /tt-btn-primary/)
  assert.doesNotMatch(buttons[1].props.className, /tt-btn-primary/)

  // Done: reactivate leads, and the hint explains why dispatch needs it first.
  const finished = actionsOf({ id: 'task-3', kind: 'task', status: 'done', completed: true })
  buttons = buttonsOf(finished)
  assert.deepEqual(buttons.map((entry) => entry.props.children), ['action_activate', 'dispatch', 'more'])
  assert.match(buttons[0].props.className, /tt-btn-primary/)
  assert.ok(expand(finished).some((entry) => entry.props.className === 'tt-hint tt-action-hint' && entry.props.children === 'dispatchCompletedHint'))

  // A resolved bug leads with Close, but Close is outlined red, never a blue primary.
  const resolved = actionsOf({ id: 'bug-1', kind: 'bug', status: 'resolved', resolved: true })
  buttons = buttonsOf(resolved)
  assert.equal(buttons[0].props.children, 'action_close')
  assert.match(buttons[0].props.className, /tt-btn-danger/)
  assert.doesNotMatch(buttons[0].props.className, /tt-btn-primary/)

  // Read-only channel: dispatch is the only action, so it gets the primary style.
  const readOnly = TaskActions({ story: { id: 'task-4', kind: 'task', status: 'doing' }, t, onDispatch: () => {} })
  buttons = buttonsOf(readOnly)
  assert.deepEqual(buttons.map((entry) => entry.props.children), ['dispatch'])
  assert.match(buttons[0].props.className, /tt-btn-primary/)

  // The 更多 disclosure expands the tray in place; choosing an action closes it.
  let trayOpen = false
  const written = []
  const StateReact = fakeReact()
  StateReact.useState = (initial) => [trayOpen, (next) => { trayOpen = typeof next === 'function' ? next(trayOpen) : next }]
  const StateActions = (captured ?? globalThis.__taskHubBundle).factory(() => StateReact).__test.TaskActions
  const story = { id: 'task-5', uid: 'task-5', kind: 'task', status: 'wait' }
  const closed = StateActions({ story, t, onDispatch: () => {}, onWrite: (...args) => written.push(args) })
  moreButtonOf(closed).props.onClick()
  assert.equal(trayOpen, true)
  const opened = StateActions({ story, t, onDispatch: () => {}, onWrite: (...args) => written.push(args) })
  const trayButtons = buttonsOf(opened)
  assert.deepEqual(trayButtons.map((entry) => entry.props.children), ['dispatch', 'more', 'action_start', 'action_finish', 'action_assign', 'action_close'])
  assert.match(trayButtons.find((entry) => entry.props.children === 'action_close').props.className, /tt-btn-danger/)
  trayButtons.find((entry) => entry.props.children === 'action_start').props.onClick()
  assert.equal(trayOpen, false)
  assert.deepEqual(written, [[story, 'start']])

  // While the tray is open it listens for Escape and outside clicks, and
  // removes both listeners as soon as it closes.
  const listeners = new Map()
  let effectCleanup
  let listenerOpen = false
  const ListenerReact = fakeReact()
  ListenerReact.useState = (initial) => [listenerOpen, (next) => { listenerOpen = typeof next === 'function' ? next(listenerOpen) : next }]
  ListenerReact.useEffect = (fn) => {
    if (typeof effectCleanup === 'function') effectCleanup()
    effectCleanup = fn()
  }
  const previousDocument = globalThis.document
  globalThis.document = {
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  }
  try {
    const ListenerActions = (captured ?? globalThis.__taskHubBundle).factory(() => ListenerReact).__test.TaskActions
    const renderActions = () => ListenerActions({ story, t, onDispatch: () => {}, onWrite: () => {} })
    moreButtonOf(renderActions()).props.onClick()
    const withListeners = renderActions()
    assert.ok(buttonsOf(withListeners).some((entry) => entry.props.children === 'action_start'))
    assert.deepEqual([...listeners.keys()].sort(), ['keydown', 'mousedown'])
    listeners.get('keydown')({ key: 'Escape' })
    assert.equal(listenerOpen, false)
    moreButtonOf(renderActions()).props.onClick()
    renderActions()
    listeners.get('mousedown')({ target: {} })
    assert.equal(listenerOpen, false)
    renderActions()
    assert.equal(listeners.size, 0)
  } finally {
    globalThis.document = previousDocument
  }
})

test('task cards merge metadata into one row and mark the external link', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { TaskCard } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test
  const labels = {
    due: '截止',
    openSource: '在禅道打开',
    priorityTip: '优先级：P1 最高，P4 最低',
    priority: '优先级',
    zentaoKindTask: '任务',
    more: '更多',
    moreActions: '更多操作',
    moreActionsFor: '更多操作：{name}',
    dispatch: '派发 Agent',
  }
  const t = (key) => labels[key] ?? key
  const story = {
    id: 'task-2467',
    shortId: '#2467',
    kind: 'task',
    name: '每日福利领取迭代-backend',
    owner: 'xinwei',
    priority: '3',
    priorityLabel: 'P3',
    due: '2026-12-31 00:00:00',
    url: 'https://zentao.example.com/task-view-2467.html',
  }

  const card = TaskCard({ story, t, onDispatch: () => {}, onWrite: () => {} })
  assert.equal(card.type, 'article')
  assert.equal(card.props.className, 'tt-card')
  // Exactly one metadata row: kind, id, priority chip, due date.
  assert.equal(card.props.children.length, 3)
  const metaRow = card.props.children[0]
  assert.equal(metaRow.props.className, 'tt-meta')
  assert.equal(metaRow.props.children.length, 4)
  assert.equal(metaRow.props.children[0].props.children, '任务')
  assert.equal(metaRow.props.children[1].props.children, '#2467')
  assert.equal(metaRow.props.children[2].props.className, 'tt-prio tt-prio-p3')
  assert.equal(metaRow.props.children[2].props.children, 'P3')
  assert.equal(metaRow.props.children[2].props.title, '优先级：P1 最高，P4 最低')
  assert.match(render(metaRow), /截止 2026-12-31/)
  // The owner is the current ZenTao account on every row of 「my work」; it no
  // longer occupies a spot on the card.
  assert.doesNotMatch(render(card), /xinwei/)

  // The title is visibly a link to ZenTao: tooltip, external-link icon, hover style.
  const title = card.props.children[1]
  assert.equal(title.props.className, 'tt-card-title')
  assert.equal(title.props.title, '在禅道打开')
  assert.equal(title.props.href, story.url)
  assert.equal(title.props.target, '_blank')
  assert.equal(title.props.children[0].props.children, story.name)
  assert.match(render(title), /<svg>/)
  // The overflow trigger names the item so screen readers can tell rows apart.
  const more = expand(card).find((node) => node.type === 'button' && /\btt-more-btn\b/.test(String(node.props?.className ?? '')))
  assert.equal(more.props.children, '更多')
  assert.equal(more.props['aria-label'], '更多操作：每日福利领取迭代-backend')

  const high = TaskCard({ story: { ...story, priorityLabel: 'P1', due: '' }, t, onDispatch: () => {}, onWrite: () => {} })
  assert.equal(high.props.children[0].props.children[2].props.className, 'tt-prio tt-prio-p1')
  assert.equal(high.props.children[0].props.children.length, 3)

  const noUrl = TaskCard({ story: { ...story, url: '' }, t, onDispatch: () => {}, onWrite: () => {} })
  assert.doesNotMatch(render(noUrl.props.children[1]), /<svg>/)
  assert.equal(noUrl.props.children[1].props.title, undefined)
})

test('a modal keeps its focus effect stable when the parent re-renders', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')

  let previousFocus = 0
  let targetFocus = 0
  const previous = { focus: () => { previousFocus += 1 } }
  const target = { focus: () => { targetFocus += 1 } }
  const modalElement = { querySelector: () => target }
  const keyListeners = new Map()
  const realWindow = globalThis.window
  const realDocument = globalThis.document
  globalThis.window = {
    addEventListener: (type, fn) => keyListeners.set(type, fn),
    removeEventListener: (type) => keyListeners.delete(type),
  }
  globalThis.document = { activeElement: previous }
  try {
    const refs = []
    let refCalls = 0
    let previousDeps
    let cleanup
    let effectRuns = 0
    const react = fakeReact()
    // Stable refs across renders, like React: ref 0 is Modal's dialog ref,
    // ref 1 is its close-handler ref.
    react.useRef = (initial) => {
      const index = refCalls++
      if (!refs[index]) refs[index] = { current: index === 0 ? modalElement : initial }
      return refs[index]
    }
    react.useEffect = (fn, deps = []) => {
      const changed = !previousDeps || deps.length !== previousDeps.length || deps.some((dep, index) => !Object.is(dep, previousDeps[index]))
      previousDeps = [...deps]
      if (!changed) return
      if (typeof cleanup === 'function') cleanup()
      effectRuns += 1
      cleanup = fn()
    }
    const { Modal } = (captured ?? globalThis.__taskHubBundle).factory(() => react).__test
    let firstCloseCalls = 0
    let secondCloseCalls = 0
    const renderModal = (onClose) => {
      refCalls = 0
      return Modal({ t: (key) => key, title: 'demo', onClose, children: null })
    }

    renderModal(() => { firstCloseCalls += 1 })
    // A parent re-render hands Modal a new arrow function (e.g. after typing).
    renderModal(() => { secondCloseCalls += 1 })
    assert.equal(effectRuns, 1, 'the mount effect must not rerun on a new onClose identity')
    assert.equal(targetFocus, 1, 'focus stays inside the field the user is editing')
    assert.equal(previousFocus, 0)
    assert.equal(keyListeners.size, 1)
    keyListeners.get('keydown')({ key: 'Escape' })
    assert.deepEqual([firstCloseCalls, secondCloseCalls], [0, 1], 'Escape calls the latest onClose')
    cleanup()
    assert.equal(previousFocus, 1, 'closing restores focus to the opener')
    assert.equal(keyListeners.size, 0)
  } finally {
    globalThis.window = realWindow
    globalThis.document = realDocument
  }
})


test('a broken write plan cannot be confirmed, and roster failures are reported', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { WriteModal } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test
  const t = (key) => key
  const item = { id: 'task-2260', shortId: '#2260', name: '调研', kind: 'task', vStatus: '未开始' }

  const find = (node, pred) => {
    if (!node || typeof node !== 'object') return null
    if (pred(node)) return node
    const kids = node.props?.children
    for (const kid of Array.isArray(kids) ? kids : [kids]) {
      const hit = find(kid, pred)
      if (hit) return hit
    }
    return null
  }
  const plan = { summary: '把任务指派给 anna', request: { method: 'PUT', path: '/tasks/2260', body: { assignedTo: 'anna' } } }
  const modal = (patch) =>
    WriteModal({
      t,
      item,
      action: 'assign',
      input: { assignedTo: '' },
      setInput: () => {},
      plan,
      planError: '',
      busy: false,
      error: null,
      resolutions: [],
      bugTypes: [],
      users: [],
      peopleError: '',
      onSubmit: () => {},
      onClose: () => {},
      ...patch,
    })
  const confirmOf = (node) => find(node, (n) => n.type === 'button' && n.props?.children === 'writeConfirm_assign')

  assert.equal(confirmOf(modal({})).props.disabled, false)

  const broken = confirmOf(modal({ plan: null, planError: '不支持的回写动作：assign' }))
  assert.equal(broken.props.disabled, true)
  assert.match(broken.props.title, /不支持的回写动作/)

  // A failing roster keeps its reason; it must not read as "nobody to pick".
  assert.ok(find(modal({ peopleError: '禅道返回 404' }), (n) => String(n.props?.hint ?? '').includes('404')))

  // Button labels lose their ellipsis; the dialog title and confirm button
  // say exactly which action is about to happen.
  const labels = {
    action_finish: '完成',
    action_assign: '指派',
    action_close: '关闭',
    action_resolve: '解决',
    writeTitle_task: '{action}任务 #{id}',
    writeTitle_bug: '{action} Bug #{id}',
    writeTitle_story: '{action}需求 #{id}',
    writeConfirm_finish: '确认完成',
    writeConfirm_close: '确认关闭',
    writeConfirm_resolve: '确认解决',
  }
  const tt = (key) => labels[key] ?? key
  const modalProps = {
    t: tt,
    item,
    input: {},
    setInput: () => {},
    plan,
    planError: '',
    busy: false,
    error: null,
    resolutions: [],
    bugTypes: [],
    users: [],
    peopleError: '',
    onSubmit: () => {},
    onClose: () => {},
  }
  const finishModal = WriteModal({ ...modalProps, action: 'finish' })
  assert.equal(finishModal.props.title, '完成任务 #2260')
  assert.match(render(finishModal), /确认完成/)
  assert.doesNotMatch(render(finishModal), /确认回写/)
  const closeModal = WriteModal({ ...modalProps, action: 'close' })
  assert.equal(closeModal.props.title, '关闭任务 #2260')
  assert.match(render(closeModal), /确认关闭/)
  const bugModal = WriteModal({ ...modalProps, action: 'resolve', item: { ...item, id: 'bug-9', shortId: '#9', kind: 'bug' } })
  assert.equal(bugModal.props.title, '解决 Bug #9')
})

test('containers are only offered when the list came from enumeration', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { containersNeeded, containerChoices, containerPatch } =
    (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test

  // /my/* answered: containers play no part in the query.
  assert.equal(containersNeeded({ serverFiltered: true }), false)
  assert.equal(containersNeeded(undefined), false)
  // Enumeration (v1, 地盘 off, auto fallback) needs them.
  assert.equal(containersNeeded({ channel: 'v1' }), true)
  assert.equal(containersNeeded({ serverFiltered: false }), true)

  const catalog = [
    { kind: 'product', id: '6', name: '天天跳绳' },
    { kind: 'product', id: '5', name: 'Kuaidong' },
    { kind: 'project', id: '9', name: '某项目' },
  ]
  assert.deepEqual(containerChoices({ catalog, scope: 'product' }).map((c) => c.id), ['6', '5'])
  assert.deepEqual(containerChoices({ catalog, scope: 'project' }).map((c) => c.id), ['9'])
  // A saved id the catalogue no longer returns is still offered, named from settings.
  const kept = containerChoices({ catalog, scope: 'product', savedIds: ['6', '7'], names: { 7: '体智云 APP' } })
  assert.deepEqual(kept.map((c) => `${c.id}:${c.name}`), ['6:天天跳绳', '5:Kuaidong', '7:体智云 APP'])

  const choices = containerChoices({ catalog, scope: 'product' })
  assert.deepEqual(containerPatch(['6', '6', ' 5 ', 'x'], choices), {
    containerIds: ['6', '5'],
    containerNames: { 6: '天天跳绳', 5: 'Kuaidong' },
  })
  assert.deepEqual(containerPatch([], choices), { containerIds: [], containerNames: {} })
})

test('the container picker renders a trigger and an empty catalogue hint', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { ContainerPicker } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test
  const trigger = ContainerPicker({
    t: (key) => key,
    scope: 'product',
    savedIds: ['6', '5'],
    savedNames: { 6: '天天跳绳', 5: 'Kuaidong' },
    onApplied: () => {},
  })
  assert.equal(trigger.props.className, 'tt-scope')
  assert.match(render(trigger), /containersLabel/)
  assert.match(render(trigger), /· 2/)
})

test('the assignee field searches by name, account and initials', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const { fuzzyRank, filterOptions, Combobox } = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact()).__test

  // Native selects only jump by first character; these ranks drive a real search.
  assert.equal(fuzzyRank('lijialuo', '李佳洛 · lijialuo'), 1, 'contains')
  assert.equal(fuzzyRank('李佳洛', '李佳洛 · lijialuo'), 0, 'prefix')
  assert.equal(fuzzyRank('ljl', '李佳洛 · lijialuo'), 2, 'subsequence on the account')
  assert.equal(fuzzyRank('lj', '李佳洛 · lijialuo'), 2)
  assert.equal(fuzzyRank('zzz', '李佳洛 · lijialuo'), null)
  assert.equal(fuzzyRank('   ', 'anything'), 0, 'empty query keeps everything')

  const users = [
    { value: 'lijialuo', label: '李佳洛 · lijialuo' },
    { value: 'lixinghui', label: '李星辉 · lixinghui' },
    { value: 'zhangjinghong', label: 'Johnny 张惊鸿 · zhangjinghong' },
  ]
  assert.deepEqual(filterOptions(users, 'ljl').map((u) => u.value), ['lijialuo'])
  assert.deepEqual(filterOptions(users, '李').map((u) => u.value), ['lijialuo', 'lixinghui'])
  assert.deepEqual(filterOptions(users, 'johnny').map((u) => u.value), ['zhangjinghong'])
  assert.deepEqual(filterOptions(users, '').map((u) => u.value), ['lijialuo', 'lixinghui', 'zhangjinghong'])
  assert.deepEqual(filterOptions(users, 'qqq'), [])

  // The trigger shows the current choice and advertises itself as a listbox.
  const closed = Combobox({
    value: 'lixinghui',
    options: users,
    onChange: () => {},
    placeholder: 'pick',
    ariaLabel: 'assignee',
    allowEmpty: true,
    emptyLabel: 'keep',
  })
  assert.equal(closed.props.className, 'tt-combo')
  const trigger = closed.props.children[0]
  assert.equal(trigger.props.children, '李星辉 · lixinghui')
  assert.equal(trigger.props['aria-haspopup'], 'listbox')
  assert.equal(trigger.props['aria-expanded'], 'false')
  // Nothing selected yet: the empty option names itself on the trigger.
  const empty = Combobox({ value: '', options: users, onChange: () => {}, allowEmpty: true, emptyLabel: '（不改变）' })
  assert.equal(empty.props.children[0].props.children, '（不改变）')
})

test('the assignee control distinguishes its trigger from its search box', async () => {
  let captured
  globalThis.window = { __ModuleLoader__: { load: (bundle) => { captured = bundle } } }
  await import('../lib/client.js')
  const client = (captured ?? globalThis.__taskHubBundle).factory(() => fakeReact())
  const { Combobox, personLabel, Field, WriteModal } = client.__test

  // Closed and empty: the trigger names the action, the search placeholder
  // belongs to the input inside the list.
  const combo = Combobox({
    value: '',
    options: [{ value: 'anna', label: '安娜 · anna' }],
    onChange: () => {},
    placeholder: '搜索姓名或账号',
    selectLabel: '选择人员',
    ariaLabel: 'assignedTo',
  })
  assert.equal(combo.props.children[0].props.children, '选择人员')
  assert.match(combo.props.children[0].props.className, /tt-combo-empty/)

  // "admin · admin" says nothing twice.
  assert.equal(personLabel({ name: 'admin', account: 'admin' }), 'admin')
  assert.equal(personLabel({ name: '李佳洛', account: 'lijialuo' }), '李佳洛 · lijialuo')
  assert.equal(personLabel({ name: '', account: 'lijialuo' }), 'lijialuo')
  assert.equal(personLabel({ name: '安娜', account: '' }), '安娜')

  // The hint can sit above the control so an expanded list cannot push it away.
  const above = Field({ label: 'l', hint: 'h', hintFirst: true, children: 'control' })
  assert.equal(above.props.children[1].props.className, 'tt-hint')
  assert.equal(above.props.children[2], 'control')
  const below = Field({ label: 'l', hint: 'h', children: 'control' })
  assert.equal(below.props.children[1], 'control')
  assert.equal(below.props.children[2].props.className, 'tt-hint')

  // A failed plan is painted as a failure, not as the summary.
  const modal = WriteModal({
    t: (key) => key,
    item: { id: 'task-1', shortId: '#1', name: 'x', kind: 'task' },
    action: 'assign',
    input: { assignedTo: '' },
    setInput: () => {},
    plan: null,
    planError: '请选择要指派给的人',
    busy: false,
    error: null,
    resolutions: [],
    bugTypes: [],
    users: [],
    peopleError: '',
    onSubmit: () => {},
    onClose: () => {},
  })
  let errorNode = null
  const walk = (node) => {
    if (!node || typeof node !== 'object' || errorNode) return
    if (node.props?.className === 'tt-plan-error') errorNode = node
    const kids = node.props?.children
    for (const kid of Array.isArray(kids) ? kids : [kids]) walk(kid)
  }
  walk(modal)
  assert.ok(errorNode, 'the plan error gets its own style')
  assert.equal(errorNode.props.children, '请选择要指派给的人')
})
