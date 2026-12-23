import { IAIJudge } from '../../domain/contracts.js';
import { JudgeIssue, RiskLevel } from '../../domain/entities.js';
import { findConflicts } from '../../domain/needs.js';
import { dependencyProblems, rulesWithoutApprover, traceMatrix } from '../../domain/verification.js';

/**
 * Strategy Pattern cho 5 AI Judge độc lập.
 * Open/Closed Principle: muốn thêm Judge mới (vd: PerformanceJudge) chỉ cần
 * implement IAIJudge và đăng ký vào JudgeRegistry mà không sửa SpecLoopOrchestrator.
 *
 * Theo triết lý forge-of-thought: mỗi Judge chỉ nhận SpecDocument hiện tại
 * (không đọc lịch sử chat) để phản biện độc lập, khách quan.
 */

/** Use Case có thể ghi nhiều vai trò trong một chuỗi; chỉ cần nhận ra ít nhất một vai trò. */
const namesKnownActor = (text, actors) => actors.some((a) => String(text).toLowerCase().includes(a.toLowerCase()));

export class RequirementJudge extends IAIJudge {
  get judgeName() {
    return 'Requirement Judge';
  }
  get focusArea() {
    return 'Kiểm tra yêu cầu còn thiếu hoặc mâu thuẫn';
  }

  async evaluate(document, llm) {
    const issues = [];
    if (!document.scope) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-01',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'SCOPE',
          description: 'Chưa xác định phạm vi hệ thống (Scope).',
          suggestion: 'Bổ sung phạm vi triển khai cụ thể ở Bước 1.',
        })
      );
    }
    const singleUser = /cá nhân|một người dùng|1 người dùng/i.test(document.scope);
    if (document.actors.length < (singleUser ? 1 : 2)) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-02',
          judgeName: this.judgeName,
          severity: document.actors.length ? 'LOW' : 'HIGH',
          targetRef: 'ACTORS',
          description: document.actors.length ? 'Chỉ có một vai trò, nên ai mở được ứng dụng cũng làm được mọi việc.' : 'Chưa có tác nhân (Actors) nào.',
          suggestion: 'Tách ít nhất 2 nhóm người dùng có quyền khác nhau, hoặc ghi rõ trong phạm vi là ứng dụng cho một người dùng nếu đây là chủ ý.',
        })
      );
    }
    const brokenUseCases = document.useCases.filter((u) => !namesKnownActor(u.actor, document.actors));
    if (brokenUseCases.length) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-04',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: brokenUseCases.map((u) => u.id).join(', '),
          description: `Use Case giao cho vai trò không có trong danh sách tác nhân: ${brokenUseCases.map((u) => u.actor).join('; ')}.`,
          suggestion: 'Dùng đúng tên vai trò ở mục Tác nhân, hoặc bổ sung vai trò còn thiếu.',
        })
      );
    }
    if (document.useCases.length && document.useCases.length < document.features.length) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-05',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'USE_CASES',
          description: `Có ${document.features.length} chức năng nhưng chỉ có ${document.useCases.length} Use Case.`,
          suggestion: 'Viết Use Case cho mọi chức năng, hoặc bỏ chức năng chưa làm khỏi phiên bản đầu.',
        })
      );
    }
    const [unapproved] = rulesWithoutApprover(document);
    if (unapproved) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-06',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: unapproved.rule.id,
          description: `Mâu thuẫn: ${unapproved.rule.id} cần "${unapproved.role}" phê duyệt, nhưng danh sách tác nhân không có vai trò này nên không ai duyệt được.`,
          suggestion: `Thêm vai trò ${unapproved.role} vào mục Tác nhân, hoặc giao việc duyệt cho một vai trò đã có.`,
        })
      );
    }
    if (!document.businessRules || document.businessRules.length === 0) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-03',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'BUSINESS_RULES',
          description: 'Thiếu Quy tắc nghiệp vụ (Business Rules) cho các thao tác nhạy cảm.',
          suggestion: 'Bổ sung ít nhất 1 quy tắc nghiệp vụ kiểm soát dữ liệu.',
        })
      );
    }
    for (const conflict of findConflicts(document.customerNeeds || [], document.clarifications || [])) {
      issues.push(
        new JudgeIssue({
          id: `REQ-MT-${conflict.id}`,
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'CUSTOMER_NEEDS',
          description: `Mong muốn của khách có chỗ mâu thuẫn: ${conflict.message}`,
          suggestion: 'Hỏi lại khách để chốt một hướng, rồi ghi hướng đó thành quy tắc nghiệp vụ.',
        })
      );
    }
    const aiExtra = await llm.completeStructured('judge_evaluate', {
      judgeName: this.judgeName,
      focusArea: this.focusArea,
      document,
    });
    for (const item of aiExtra.issues || []) {
      issues.push(new JudgeIssue({ ...item, judgeName: this.judgeName }));
    }
    return issues;
  }
}

export class ArchitectureJudge extends IAIJudge {
  get judgeName() {
    return 'Architecture Judge';
  }
  get focusArea() {
    return 'Kiểm tra tính phù hợp của kiến trúc phần mềm';
  }

  async evaluate(document, llm) {
    const issues = [];
    if (!document.architectureChoice) {
      issues.push(
        new JudgeIssue({
          id: 'ARCH-01',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'ARCHITECTURE',
          description: 'Chưa lựa chọn kiến trúc phần mềm.',
          suggestion: 'Chọn kiến trúc phù hợp quy mô (Layered / Clean / Modular Monolith).',
        })
      );
    } else if (
      /microservices/i.test(document.architectureChoice) &&
      /một trường|nhỏ|cá nhân|single/i.test(document.scope)
    ) {
      issues.push(
        new JudgeIssue({
          id: 'ARCH-02',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'ARCHITECTURE',
          description: 'Mâu thuẫn kiến trúc: chọn Microservices cho phạm vi nhỏ/đơn lẻ gây phức tạp vận hành quá mức.',
          suggestion: 'Chuyển sang Modular Monolith hoặc Layered Architecture để phù hợp ngữ cảnh.',
        })
      );
    }
    const { architecture } = document;
    if (document.architectureChoice && (!architecture.components.length || !architecture.entities.length)) {
      issues.push(
        new JudgeIssue({
          id: 'ARCH-03',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'ARCHITECTURE',
          description: 'Kiến trúc mới có tên, chưa nêu các thành phần và mô hình dữ liệu.',
          suggestion: 'Liệt kê thành phần kèm trách nhiệm, và các bảng dữ liệu kèm ràng buộc.',
        })
      );
    }
    const { missing, cycle } = dependencyProblems(architecture.components);
    if (missing.length || cycle) {
      issues.push(
        new JudgeIssue({
          id: 'ARCH-04',
          judgeName: this.judgeName,
          severity: cycle ? 'HIGH' : 'LOW',
          targetRef: 'COMPONENTS',
          description: cycle
            ? `Các thành phần phụ thuộc vòng tròn: ${cycle.join(', rồi ')}.`
            : `Thành phần "${missing[0].from}" phụ thuộc "${missing[0].to}" nhưng thành phần này không có trong danh sách.`,
          suggestion: cycle ? 'Tách phần dùng chung ra một thành phần riêng để cắt vòng.' : 'Bổ sung thành phần còn thiếu hoặc sửa lại tên.',
        })
      );
    }
    const aiExtra = await llm.completeStructured('judge_evaluate', {
      judgeName: this.judgeName,
      focusArea: this.focusArea,
      document,
    });
    for (const item of aiExtra.issues || []) {
      issues.push(new JudgeIssue({ ...item, judgeName: this.judgeName }));
    }
    return issues;
  }
}

export class SecurityJudge extends IAIJudge {
  get judgeName() {
    return 'Security Judge';
  }
  get focusArea() {
    return 'Kiểm tra bảo mật và phân quyền';
  }

  async evaluate(document, llm) {
    const issues = [];
    const rulesText = (document.businessRules || []).map((r) => r.statement).join(' ').toLowerCase();
    const nfrText = (document.nonFunctionalRequirements || []).join(' ').toLowerCase();

    const freeEdit = (document.businessRules || []).find((r) => /bất (?:cứ|kỳ|kì) lúc nào|tự do sửa|không cần (?:qua )?(?:phê )?duyệt/i.test(r.statement));
    if (freeEdit) {
      issues.push(
        new JudgeIssue({
          id: 'SEC-01',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: freeEdit.id,
          description: 'Rủi ro toàn vẹn dữ liệu: cho phép chỉnh sửa dữ liệu nhạy cảm tự do không kiểm soát phê duyệt.',
          suggestion: 'Áp dụng phân quyền RBAC và luồng phê duyệt kèm nhật ký kiểm toán (Audit Log).',
        })
      );
    }
    const designText = [document.dataStorageChoice, ...document.architecture.deployment].join(' ');
    if (!/phân quyền|rbac|xác thực|auth|audit|mã hóa/i.test([rulesText, nfrText, designText].join(' '))) {
      issues.push(
        new JudgeIssue({
          id: 'SEC-02',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'NFR-SEC',
          description: 'Chưa nêu rõ cơ chế xác thực và phân quyền (Authentication / RBAC).',
          suggestion: 'Bổ sung yêu cầu phân quyền theo vai trò cho từng nhóm Actor.',
        })
      );
    }
    // Chỉ một vai trò thì không có quyền nào để thử vượt.
    if (document.actors.length > 1 && document.testCases.length && !document.testCases.some((t) => /quyền/i.test(`${t.type} ${t.title}`))) {
      issues.push(
        new JudgeIssue({
          id: 'SEC-03',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'TEST_CASES',
          description: 'Chưa có test case nào thử truy cập sai quyền.',
          suggestion: 'Thêm test gửi thẳng yêu cầu bằng tài khoản không có quyền và mong đợi lỗi 403.',
        })
      );
    }
    const aiExtra = await llm.completeStructured('judge_evaluate', {
      judgeName: this.judgeName,
      focusArea: this.focusArea,
      document,
    });
    for (const item of aiExtra.issues || []) {
      issues.push(new JudgeIssue({ ...item, judgeName: this.judgeName }));
    }
    return issues;
  }
}

export class TestingJudge extends IAIJudge {
  get judgeName() {
    return 'Testing Judge';
  }
  get focusArea() {
    return 'Kiểm tra các yêu cầu có thể kiểm thử được hay không';
  }

  async evaluate(document, llm) {
    const issues = [];
    const missingAc = (document.useCases || []).filter(
      (u) => !u.acceptanceCriteria || u.acceptanceCriteria.length === 0
    );
    if ((document.useCases || []).length === 0) {
      issues.push(
        new JudgeIssue({
          id: 'TEST-01',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'USE_CASES',
          description: 'Chưa có Use Case chi tiết nên chưa thể xây dựng kịch bản kiểm thử.',
          suggestion: 'Hoàn thành Bước 6 để sinh Use Cases kèm Acceptance Criteria.',
        })
      );
    } else if (missingAc.length > 0) {
      issues.push(
        new JudgeIssue({
          id: 'TEST-02',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: missingAc.map((u) => u.id).join(', '),
          description: `Có ${missingAc.length} Use Case chưa có tiêu chí chấp nhận (Acceptance Criteria) đo lường được.`,
          suggestion: 'Bổ sung điều kiện Given/When/Then cho từng Use Case.',
        })
      );
    }
    const noExceptions = document.useCases.filter((u) => !u.exceptionFlows.length);
    if (noExceptions.length) {
      issues.push(
        new JudgeIssue({
          id: 'TEST-03',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: noExceptions.map((u) => u.id).join(', '),
          description: `Có ${noExceptions.length} Use Case chỉ có luồng suôn sẻ, chưa nói hệ thống làm gì khi có lỗi.`,
          suggestion: 'Bổ sung luồng ngoại lệ: dữ liệu sai, thiếu quyền, trùng lặp, mất kết nối.',
        })
      );
    }
    const untested = traceMatrix(document).filter((r) => !r.tests.length);
    if (document.useCases.length && untested.length) {
      issues.push(
        new JudgeIssue({
          id: 'TEST-04',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: untested.map((r) => r.id).join(', '),
          description: `Có ${untested.length} yêu cầu chưa có test case nào.`,
          suggestion: 'Viết ít nhất một test case cho mỗi quy tắc nghiệp vụ và mỗi Use Case.',
        })
      );
    }
    const aiExtra = await llm.completeStructured('judge_evaluate', {
      judgeName: this.judgeName,
      focusArea: this.focusArea,
      document,
    });
    for (const item of aiExtra.issues || []) {
      issues.push(new JudgeIssue({ ...item, judgeName: this.judgeName }));
    }
    return issues;
  }
}

export class FeasibilityJudge extends IAIJudge {
  get judgeName() {
    return 'Feasibility Judge';
  }
  get focusArea() {
    return 'Kiểm tra tính khả thi khi triển khai';
  }

  async evaluate(document, llm) {
    const issues = [];
    if (!document.dataStorageChoice) {
      issues.push(
        new JudgeIssue({
          id: 'FEAS-01',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: 'STORAGE',
          description: 'Chưa xác định giải pháp lưu trữ dữ liệu (SQL/NoSQL).',
          suggestion: 'Chọn rõ mô hình lưu trữ phù hợp với dữ liệu đặc tả.',
        })
      );
    }
    if ((document.features || []).length > 10) {
      issues.push(
        new JudgeIssue({
          id: 'FEAS-02',
          judgeName: this.judgeName,
          severity: 'LOW',
          targetRef: 'FEATURES',
          description: 'Số lượng chức năng lớn (>10), rủi ro quá tải cho giai đoạn MVP.',
          suggestion: 'Phân chia ưu tiên MVP (Phase 1) và giai đoạn mở rộng (Phase 2).',
        })
      );
    }
    const unmanaged = document.risks.filter((r) => r.level === RiskLevel.HIGH && !r.contingency);
    if (document.useCases.length && (!document.risks.length || unmanaged.length)) {
      issues.push(
        new JudgeIssue({
          id: 'FEAS-03',
          judgeName: this.judgeName,
          severity: 'MEDIUM',
          targetRef: unmanaged.map((r) => r.id).join(', ') || 'RISKS',
          description: unmanaged.length ? 'Có rủi ro mức cao chưa có phương án khi rủi ro xảy ra.' : 'Chưa đánh giá rủi ro.',
          suggestion: 'Ghi khả năng xảy ra, mức ảnh hưởng, cách giảm và phương án dự phòng cho từng rủi ro.',
        })
      );
    }
    const aiExtra = await llm.completeStructured('judge_evaluate', {
      judgeName: this.judgeName,
      focusArea: this.focusArea,
      document,
    });
    for (const item of aiExtra.issues || []) {
      issues.push(new JudgeIssue({ ...item, judgeName: this.judgeName }));
    }
    return issues;
  }
}

/**
 * Registry Pattern: quản lý danh sách AI Judges.
 */
export class JudgeRegistry {
  constructor(judges = null) {
    this._judges = judges || [
      new RequirementJudge(),
      new ArchitectureJudge(),
      new SecurityJudge(),
      new TestingJudge(),
      new FeasibilityJudge(),
    ];
  }

  register(judge) {
    this._judges.push(judge);
  }

  getAll() {
    return [...this._judges];
  }
}
