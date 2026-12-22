import { EventBus } from '../application/EventBus.js';
import { IllustrationRegistry } from '../application/illustrations/Illustrators.js';
import { JudgeRegistry } from '../application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../application/SpecLoopOrchestrator.js';
import { StepFactory } from '../application/steps/StepHandlers.js';
import { AiSettingsStore } from '../infrastructure/AiSettingsStore.js';
import { LLMProviderFactory } from '../infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../infrastructure/MarkdownExporter.js';
import { ArchivedSpecRepository, createBrowserRepository } from '../infrastructure/Repositories.js';
import { ServerProjectArchive } from '../infrastructure/ServerProjectArchive.js';
import { SvgSceneRenderer } from '../infrastructure/SvgSceneRenderer.js';
import { el, toast } from './dom.js';
import { IllustrationPanel } from './views/IllustrationPanel.js';
import { JudgePanel } from './views/JudgePanel.js';
import { renderProjects, renderVersions } from './views/LibraryViews.js';
import { SpecView } from './views/SpecView.js';
import { UsageView } from './views/UsageView.js';
import { WorkspaceView } from './views/WorkspaceView.js';

const $ = (id) => document.getElementById(id);
const VIEWS = ['trang-chu', 'du-an', 'lich-su', 'tro-giup', 'lich-su-dung'];
const SESSION_EVENTS = ['session:started', 'needs:updated', 'spec:updated', 'judges:completed', 'issue:resolved', 'spec:finalized'];

/**
 * Presentation Controller: nối các view với SpecLoopOrchestrator, không chứa quy tắc nghiệp vụ.
 */
class AppController {
  constructor() {
    this.eventBus = new EventBus();
    const archive = new ServerProjectArchive();
    this.repo = new ArchivedSpecRepository(createBrowserRepository(), archive);
    this.usageView = new UsageView({ root: $('view-lich-su-dung'), archive });
    this.stepFactory = new StepFactory();
    this.judgeRegistry = new JudgeRegistry();
    this.exporter = new MarkdownExporter();
    this.aiStore = new AiSettingsStore();
    this.aiSettings = this.aiStore.load();
    this._applyAi();

    this.session = null;
    this.prompt = null;
    this.selectedVersion = null;
    this.busy = false;

    const steps = this.stepFactory.listSteps();
    const judges = this.judgeRegistry.getAll();
    this.workspace = new WorkspaceView({
      steps,
      onAnalyze: (idea) => this._run(() => this._analyze(idea)),
      onSubmit: (answer) => this._run(() => this._submit(answer)),
      onNew: () => this._newProject(),
      needs: {
        onAnswer: (answer, draft) => this._changeNeeds((id) => this.orchestrator.answerConsult(id, answer, draft)),
        onSkip: (draft) => this._changeNeeds((id) => this.orchestrator.skipConsult(id, draft)),
        onConfirm: (choice, draft) => this._changeNeeds((id) => this.orchestrator.confirmNeed(id, choice, draft)),
        onStatement: (text, draft) =>
          this._changeNeeds(async (id) => {
            const update = await this.orchestrator.addStatement(id, text, draft);
            toast(update.result ? 'Đã cập nhật dự đoán theo lời vừa ghi.' : 'Đã ghi lại lời này, nhưng chưa rút được dự đoán mới.');
            return update;
          }),
      },
    });
    this.judgePanel = new JudgePanel({
      judges,
      onRun: () => this._run(() => this.orchestrator.runJudges(this.session.id)),
      onResolve: (issue) => this._run(() => this.orchestrator.resolveIssue(this.session.id, issue.id, issue.suggestion)),
    });
    this.specView = new SpecView({ exporter: this.exporter });
    this.illustrationPanel = new IllustrationPanel({
      root: $('illustrations'),
      dialog: $('presentation'),
      registry: new IllustrationRegistry(),
      renderer: new SvgSceneRenderer(),
    });

    $('helpSteps').append(...steps.map((s) => el('li', {}, s.stepTitle)));
    $('helpJudges').append(...judges.flatMap((j) => [el('dt', {}, j.judgeName), el('dd', {}, j.focusArea)]));

    for (const name of SESSION_EVENTS) {
      this.eventBus.subscribe(name, ({ session }) => {
        this.session = session;
      });
    }
    this._bindEvents();
    this._render();
    this._route();
  }

  _buildOrchestrator(llmConfig) {
    return new SpecLoopOrchestrator({
      repository: this.repo,
      llmProvider: LLMProviderFactory.create(llmConfig),
      stepFactory: this.stepFactory,
      judgeRegistry: this.judgeRegistry,
      eventBus: this.eventBus,
      exporter: this.exporter,
    });
  }

  _changeKey(key) {
    const { [this.aiSettings.type]: _old, ...others } = this.aiSettings.keys;
    this._changeAi({ keys: key ? { ...others, [this.aiSettings.type]: key } : others });
  }

  _changeAi(changes) {
    this.aiSettings = { ...this.aiSettings, ...changes };
    if (!this.aiStore.save(this.aiSettings)) toast('Trình duyệt không cho lưu. Key hoặc mã chỉ dùng được đến khi tải lại trang.');
    this._applyAi();
  }

  /** Dùng nguồn AI đang chọn và vẽ lại khung chọn AI cho khớp. */
  _applyAi() {
    const { type, remember, keys } = this.aiSettings;
    const isShared = type === 'server';
    const needsKey = isShared || type === 'gemini' || type === 'openai';
    const secret = isShared ? 'mã' : 'key';
    const apiKey = keys[type] || '';
    $('providerSelect').value = type;
    $('apiKeyInput').value = apiKey;
    $('rememberKey').checked = remember;
    $('apiKeyWrap').classList.toggle('hidden', !needsKey);
    $('forgetKeyBtn').classList.toggle('hidden', !apiKey);
    $('apiKeyLabel').textContent = isShared ? 'Mã truy cập' : 'API key';
    $('rememberLabel').textContent = `Nhớ ${secret} trên máy này`;
    $('forgetKeyBtn').textContent = `Xóa ${secret} đã lưu`;
    const kept = remember
      ? 'Được lưu trên trình duyệt này cho đến khi bạn xóa. Đừng chọn khi dùng máy chung.'
      : 'Còn khi tải lại trang và mất khi đóng thẻ này.';
    $('keyHint').textContent = isShared ? `Mã do chủ dự án cấp, không cần API key riêng. ${kept}` : kept;
    const name = $('providerSelect').selectedOptions[0].dataset.short;
    $('aiLabel').textContent = `AI: ${name}${needsKey && !apiKey ? ` (chưa có ${secret})` : ''}`;
    this.orchestrator = this._buildOrchestrator({
      type,
      apiKey,
      onFallback: (reason) => toast(`${name} chưa dùng được: ${reason}. Nội dung vừa rồi do Demo soạn.`),
    });
  }

  _bindEvents() {
    $('providerSelect').addEventListener('change', (e) => this._changeAi({ type: e.target.value }));
    $('apiKeyInput').addEventListener('change', (e) => this._changeKey(e.target.value.trim()));
    $('rememberKey').addEventListener('change', (e) => this._changeAi({ remember: e.target.checked }));
    $('forgetKeyBtn').addEventListener('click', () => {
      this._changeKey('');
      toast('Đã xóa khỏi trình duyệt này.');
    });
    document.addEventListener('click', (e) => {
      if (!$('aiMenu').contains(e.target)) $('aiMenu').open = false;
    });

    $('copyMdBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.specView.markdown);
        toast('Đã sao chép bản đặc tả dạng Markdown.');
      } catch {
        this.specView.show('markdown');
        toast('Trình duyệt không cho sao chép tự động. Hãy chọn nội dung bên dưới để chép.');
      }
    });
    $('downloadMdBtn').addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([this.specView.markdown], { type: 'text/markdown;charset=utf-8' }));
      el('a', { href: url, download: `${this.session.id}.md` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $('printBtn').addEventListener('click', () => {
      this.specView.show('formatted');
      window.print();
    });
    window.addEventListener('hashchange', () => this._route());
  }

  /** Chạy một tác vụ, khóa thao tác trong lúc chờ và báo lỗi nếu hỏng. */
  async _run(task) {
    if (this.busy) return;
    this.busy = true;
    $('view-trang-chu').inert = true;
    document.body.classList.add('is-busy');
    try {
      await task();
      this._render();
    } catch (error) {
      console.error(error);
      toast('Thao tác chưa thành công. Hãy thử lại.');
    } finally {
      this.busy = false;
      $('view-trang-chu').inert = false;
      document.body.classList.remove('is-busy');
    }
  }

  async _analyze(idea) {
    const { prompt } = await this.orchestrator.startSession(idea, { reuseSessionId: this.session?.id });
    this.prompt = prompt;
    this.selectedVersion = null;
  }

  _changeNeeds(action) {
    return this._run(async () => {
      const { prompt } = await action(this.session.id);
      this.prompt = prompt;
    });
  }

  async _submit(answer) {
    const { session, nextPrompt } = await this.orchestrator.submitAnswer(this.session.id, answer);
    this.prompt = nextPrompt;
    this.selectedVersion = null;
    if (!nextPrompt) await this.orchestrator.finalizeSpec(session.id);
    else if (session.currentStep === 7) await this.orchestrator.runJudges(session.id);
    window.scrollTo({ top: 0 });
  }

  async _openProject(id) {
    await this._run(async () => {
      this.session = await this.orchestrator.getSession(id);
      this.prompt = this.session.status === 'FINALIZED' ? null : await this.orchestrator.getCurrentPrompt(id);
      this.selectedVersion = null;
    });
    location.hash = 'trang-chu';
  }

  _newProject() {
    this.session = null;
    this.prompt = null;
    this.selectedVersion = null;
    this._render();
    location.hash = 'trang-chu';
  }

  _render() {
    const { session } = this;
    const judgeCard = session ? this.judgePanel.build(session) : null;
    this.workspace.render(session, this.prompt, judgeCard);

    // Bước 1 chưa có gì để đọc lại, nên phần đặc tả chỉ hiện sau quyết định đầu tiên.
    const hasSpec = Boolean(session?.decisions.length);
    $('lower').classList.toggle('hidden', !hasSpec);
    $('illustrations').classList.toggle('hidden', !hasSpec);
    if (!hasSpec) return;
    this.illustrationPanel.render(session);
    this.specView.render(session);
    const docked = session.currentStep !== 7;
    $('judgeDock').replaceChildren(...(docked ? [judgeCard] : []));
    $('lower').classList.toggle('lower-single', !docked);
  }

  async _route() {
    const requested = location.hash.slice(1);
    const name = VIEWS.includes(requested) ? requested : VIEWS[0];
    if (name === 'du-an') {
      renderProjects(await this.orchestrator.listSessions(), this.session?.id, {
        onOpen: (id) => this._openProject(id),
        onNew: () => this._newProject(),
      });
    }
    if (name === 'lich-su') this._renderVersions();
    if (name === 'lich-su-dung') this.usageView.render();
    for (const view of VIEWS) $(`view-${view}`).classList.toggle('hidden', view !== name);
    for (const link of document.querySelectorAll('.mainnav a')) {
      if (link.hash === `#${name}`) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    window.scrollTo({ top: 0 });
  }

  _renderVersions() {
    renderVersions(this.session, this.selectedVersion, {
      onSelect: (number) => {
        this.selectedVersion = number;
        this._renderVersions();
      },
    });
  }
}

new AppController();
