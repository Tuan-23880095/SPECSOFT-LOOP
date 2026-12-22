import { EventBus } from '../application/EventBus.js';
import { JudgeRegistry } from '../application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../application/SpecLoopOrchestrator.js';
import { StepFactory } from '../application/steps/StepHandlers.js';
import { UserAnswer } from '../domain/entities.js';
import { LLMProviderFactory } from '../infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../infrastructure/MarkdownExporter.js';
import { LocalStorageSpecRepository } from '../infrastructure/Repositories.js';

/**
 * Presentation Controller kết nối DOM với SpecLoopOrchestrator.
 */
class AppController {
  constructor() {
    this.eventBus = new EventBus();
    this.repo = new LocalStorageSpecRepository();
    this.stepFactory = new StepFactory();
    this.judgeRegistry = new JudgeRegistry();
    this.exporter = new MarkdownExporter();
    this.orchestrator = this._buildOrchestrator({ type: 'demo' });

    this.currentSessionId = null;
    this.selectedKey = null;
    this._bindEvents();
    this._subscribeDomainEvents();
    this._renderStepper(1);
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

  _subscribeDomainEvents() {
    const refresh = ({ session }) => {
      this._renderStepper(session.currentStep, session.status);
      this._renderLiveSpec(session);
      this._renderJudges(session);
    };
    this.eventBus.subscribe('session:started', refresh);
    this.eventBus.subscribe('spec:updated', refresh);
    this.eventBus.subscribe('judges:completed', refresh);
    this.eventBus.subscribe('issue:resolved', refresh);
    this.eventBus.subscribe('spec:finalized', refresh);
  }

  _bindEvents() {
    const $ = (id) => document.getElementById(id);

    $('providerSelect').addEventListener('change', (e) => {
      const type = e.target.value;
      $('apiKeyInput').classList.toggle('hidden', type === 'demo' || type === 'ollama');
      this.orchestrator = this._buildOrchestrator({ type, apiKey: $('apiKeyInput').value });
    });

    $('apiKeyInput').addEventListener('change', () => {
      this.orchestrator = this._buildOrchestrator({
        type: $('providerSelect').value,
        apiKey: $('apiKeyInput').value,
      });
    });

    $('sampleIdeaBtn').addEventListener('click', () => {
      $('ideaInput').value = 'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.';
    });

    $('startBtn').addEventListener('click', async () => {
      const idea = $('ideaInput').value.trim();
      if (!idea) return alert('Vui lòng nhập ý tưởng phần mềm.');
      const { session, prompt } = await this.orchestrator.startSession(idea);
      this.currentSessionId = session.id;
      $('startView').classList.add('hidden');
      $('loopView').classList.remove('hidden');
      this._renderPrompt(prompt);
    });

    $('newSessionBtn').addEventListener('click', () => {
      this.currentSessionId = null;
      $('startView').classList.remove('hidden');
      $('loopView').classList.add('hidden');
      $('ideaInput').value = '';
      this._renderStepper(1);
    });

    $('submitAnswerBtn').addEventListener('click', async () => {
      if (!this.currentSessionId || !this.selectedKey) {
        return alert('Vui lòng chọn một phương án (A, B, C hoặc D).');
      }
      const customText = $('customOptionInput').value;
      if (this.selectedKey === 'D' && !customText.trim()) {
        return alert('Vui lòng nhập nội dung cho Phương án khác.');
      }
      const { session, nextPrompt } = await this.orchestrator.submitAnswer(
        this.currentSessionId,
        new UserAnswer({ selectedKey: this.selectedKey, customText })
      );
      if (nextPrompt) {
        this._renderPrompt(nextPrompt);
        if (session.currentStep === 7) {
          await this.orchestrator.runJudges(this.currentSessionId);
        }
      } else {
        await this.orchestrator.finalizeSpec(this.currentSessionId);
        $('questionCard').innerHTML = `
          <div class="step-badge">Hoàn tất 8/8 bước</div>
          <h2>Bản đặc tả phần mềm đã sẵn sàng!</h2>
          <p class="muted">Bạn có thể xem lại ở cột bên phải, chạy lại 5 AI Judge bên dưới hoặc xuất file Markdown/PDF.</p>
        `;
      }
    });

    $('runJudgesBtn').addEventListener('click', async () => {
      if (!this.currentSessionId) return;
      await this.orchestrator.runJudges(this.currentSessionId);
    });

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.tab;
        $('tabFormatted').classList.toggle('hidden', target !== 'formatted');
        $('tabMarkdown').classList.toggle('hidden', target !== 'markdown');
        $('tabTrace').classList.toggle('hidden', target !== 'trace');
      });
    });

    $('copyMdBtn').addEventListener('click', async () => {
      const md = $('tabMarkdown').textContent;
      if (!md) return;
      await navigator.clipboard.writeText(md);
      alert('Đã copy Markdown vào clipboard!');
    });

    $('downloadMdBtn').addEventListener('click', () => {
      const md = $('tabMarkdown').textContent;
      if (!md) return;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${this.currentSessionId || 'specsoft-loop'}.md`;
      a.click();
    });

    $('printBtn').addEventListener('click', () => window.print());
  }

  _renderStepper(currentStep, status = 'IN_PROGRESS') {
    const el = document.getElementById('stepper');
    const steps = this.stepFactory.listSteps();
    el.innerHTML = steps
      .map((s) => {
        let cls = 'step-pill';
        if (status === 'FINALIZED' || s.stepNumber < currentStep) cls += ' done';
        else if (s.stepNumber === currentStep) cls += ' active';
        return `<span class="${cls}">${s.stepNumber}. ${s.stepTitle}</span>`;
      })
      .join('');
  }

  _renderPrompt(prompt) {
    this.selectedKey = null;
    document.getElementById('stepBadge').textContent = `Bước ${prompt.stepNumber} / 8 — ${prompt.stepTitle}`;
    document.getElementById('questionText').textContent = prompt.question;
    document.getElementById('explanationText').textContent = prompt.explanation || '';
    document.getElementById('customInputWrap').classList.add('hidden');
    document.getElementById('customOptionInput').value = '';

    const list = document.getElementById('optionsList');
    list.innerHTML = '';
    for (const opt of prompt.options) {
      const item = document.createElement('div');
      item.className = 'option-item';
      item.innerHTML = `
        <div class="option-key">${opt.key}</div>
        <div>
          <div><strong>${opt.label}</strong></div>
          ${opt.example ? `<div class="muted small">Ví dụ: ${opt.example}</div>` : ''}
        </div>
      `;
      item.addEventListener('click', () => {
        document.querySelectorAll('.option-item').forEach((x) => x.classList.remove('selected'));
        item.classList.add('selected');
        this.selectedKey = opt.key;
        document.getElementById('customInputWrap').classList.toggle('hidden', opt.key !== 'D');
      });
      list.appendChild(item);
    }
  }

  _renderJudges(session) {
    const statusEl = document.getElementById('judgeStatus');
    const listEl = document.getElementById('issuesList');
    if (session.judgeRounds === 0) {
      statusEl.textContent = 'Chưa chạy phản biện trong phiên này.';
      listEl.innerHTML = '';
      return;
    }
    const openCount = session.judgeIssues.filter((i) => i.status === 'OPEN').length;
    statusEl.textContent = `Vòng kiểm tra #${session.judgeRounds}: còn ${openCount}/${session.judgeIssues.length} vấn đề chưa xử lý.`;
    listEl.innerHTML = '';
    for (const issue of session.judgeIssues) {
      const card = document.createElement('div');
      card.className = `issue-card ${issue.severity} ${issue.status}`;
      card.innerHTML = `
        <div class="issue-meta">
          <span>[${issue.severity}] ${issue.judgeName} (${issue.targetRef})</span>
          <span>${issue.status}</span>
        </div>
        <div class="small">${issue.description}</div>
        <div class="muted small"><em>Gợi ý:</em> ${issue.suggestion}</div>
      `;
      if (issue.status === 'OPEN') {
        const btn = document.createElement('button');
        btn.className = 'btn btn-ghost small';
        btn.style.marginTop = '6px';
        btn.textContent = 'Đánh dấu đã xử lý & bổ sung quy tắc';
        btn.addEventListener('click', async () => {
          await this.orchestrator.resolveIssue(this.currentSessionId, issue.id, issue.suggestion);
        });
        card.appendChild(btn);
      }
      listEl.appendChild(card);
    }
  }

  _renderLiveSpec(session) {
    const doc = session.document;
    document.getElementById('tabFormatted').innerHTML = `
      <h2>${doc.projectTitle}</h2>
      <p class="muted small">Ý tưởng gốc: ${doc.rawIdea}</p>
      <h3>1. Phạm vi (Scope)</h3>
      <p>${doc.scope || '<em>Chưa xác định</em>'}</p>
      <h3>2. Tác nhân (Actors)</h3>
      <ul>${(doc.actors.length ? doc.actors : ['Chưa xác định']).map((a) => `<li>${a}</li>`).join('')}</ul>
      <h3>3. Chức năng cốt lõi (Features)</h3>
      <ul>${(doc.features.length ? doc.features : ['Chưa xác định']).map((f) => `<li>${f}</li>`).join('')}</ul>
      <h3>4. Quy tắc nghiệp vụ (Business Rules)</h3>
      ${
        doc.businessRules.length
          ? doc.businessRules.map((r) => `<div class="rule-box"><strong>${r.id} (${r.title}):</strong> ${r.statement}</div>`).join('')
          : '<p class="muted">Chưa có quy tắc nghiệp vụ.</p>'
      }
      <h3>5. Kiến trúc & Lưu trữ</h3>
      <p><strong>Kiến trúc:</strong> ${doc.architectureChoice || '<em>Chưa chọn</em>'}</p>
      <p><strong>Lưu trữ:</strong> ${doc.dataStorageChoice || '<em>Chưa chọn</em>'}</p>
      <h3>6. Use Cases (${doc.useCases.length})</h3>
      ${doc.useCases.map((u) => `<p><strong>${u.id} - ${u.name}</strong> (${u.actor}): ${u.mainFlow}</p>`).join('') || '<p class="muted">Chưa sinh Use Cases.</p>'}
    `;

    document.getElementById('tabMarkdown').textContent = this.exporter.export(session);

    document.getElementById('tabTrace').innerHTML = session.decisions.length
      ? session.decisions
          .map((d) => `<div class="rule-box"><strong>Bước ${d.stepNumber}:</strong> ${d.question}<br/>→ Chọn <strong>${d.selectedKey}.</strong> ${d.selectedLabel}</div>`)
          .join('')
      : '<p class="muted">Chưa có quyết định nào.</p>';
  }
}

window.addEventListener('DOMContentLoaded', () => new AppController());
