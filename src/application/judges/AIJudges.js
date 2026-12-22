import { IAIJudge } from '../../domain/contracts.js';
import { JudgeIssue } from '../../domain/entities.js';
import { findConflicts } from '../../domain/needs.js';

/**
 * Strategy Pattern cho 5 AI Judge độc lập.
 * Open/Closed Principle: muốn thêm Judge mới (vd: PerformanceJudge) chỉ cần
 * implement IAIJudge và đăng ký vào JudgeRegistry mà không sửa SpecLoopOrchestrator.
 *
 * Theo triết lý forge-of-thought: mỗi Judge chỉ nhận SpecDocument hiện tại
 * (không đọc lịch sử chat) để phản biện độc lập, khách quan.
 */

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
    if (!document.actors || document.actors.length < 2) {
      issues.push(
        new JudgeIssue({
          id: 'REQ-02',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'ACTORS',
          description: 'Danh sách tác nhân (Actors) quá ít hoặc chưa phân tách vai trò.',
          suggestion: 'Xác định ít nhất 2 nhóm người dùng có quyền hạn khác nhau.',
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

    if (/bất cứ lúc nào|tự do sửa|không cần duyệt/i.test(rulesText)) {
      issues.push(
        new JudgeIssue({
          id: 'SEC-01',
          judgeName: this.judgeName,
          severity: 'HIGH',
          targetRef: 'BR-01',
          description: 'Rủi ro toàn vẹn dữ liệu: cho phép chỉnh sửa dữ liệu nhạy cảm tự do không kiểm soát phê duyệt.',
          suggestion: 'Áp dụng phân quyền RBAC và luồng phê duyệt kèm nhật ký kiểm toán (Audit Log).',
        })
      );
    }
    if (!/phân quyền|rbac|xác thực|auth|audit|mã hóa/i.test(rulesText + ' ' + nfrText)) {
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
