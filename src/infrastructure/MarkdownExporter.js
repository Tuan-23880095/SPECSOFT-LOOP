import { ISpecExporter } from '../domain/contracts.js';
import { numbered, traceMatrix } from '../domain/verification.js';

const LEVELS = Object.freeze({ HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' });
const NONE = '*(Chưa xác định)*';

/** Dấu | và xuống dòng trong dữ liệu sẽ làm vỡ bảng Markdown. */
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim() || '-';
const table = (headers, rows) => [headers, headers.map(() => ':---'), ...rows.map((r) => r.map(cell))].map((r) => `| ${r.join(' | ')} |`).join('\n');
const bullets = (items, indent = '') => items.map((x) => `${indent}- ${x}`).join('\n');

/** Sơ đồ khối theo cú pháp Mermaid, GitHub và nhiều trình đọc Markdown tự vẽ thành hình. */
function componentDiagram(components) {
  const id = new Map(components.map((c, i) => [c.name, `K${i + 1}`]));
  const label = (name) => name.replace(/["\n]/g, ' ');
  return [
    '```mermaid',
    'flowchart TD',
    ...components.map((c) => `    ${id.get(c.name)}["${label(c.name)}"]`),
    ...components.flatMap((c) => c.dependsOn.filter((d) => id.has(d)).map((d) => `    ${id.get(c.name)} --> ${id.get(d)}`)),
    '```',
  ].join('\n');
}

function ruleMd(r) {
  const details = [r.appliesTo && `Áp dụng cho: ${r.appliesTo}`, r.exception && `Ngoại lệ: ${r.exception}`, r.violation && `Khi vi phạm: ${r.violation}`].filter(Boolean);
  return [`- **${r.id} (${r.title}):** ${r.statement}`, ...details.map((d) => `  - ${d}`)].join('\n');
}

function useCaseMd(u) {
  const group = (title, items) => (items.length ? [`- **${title}:**`, bullets(items, '  ')] : []);
  return [
    `### ${u.id}: ${u.name}`,
    `- **Tác nhân:** ${u.actor}`,
    `- **Kích hoạt:** ${u.trigger}`,
    ...group('Điều kiện trước', u.preconditions),
    `- **Luồng chính:** ${u.mainFlow}`,
    ...group('Luồng ngoại lệ', u.exceptionFlows),
    ...group('Kết quả sau khi xong', u.postconditions),
    ...(u.ruleIds.length ? [`- **Quy tắc áp dụng:** ${u.ruleIds.join(', ')}`] : []),
    ...group('Tiêu chí chấp nhận (AC)', u.acceptanceCriteria),
  ].join('\n');
}

function architectureMd({ components, entities, dataFlow, deployment, alternatives }) {
  const part = (title, show, body) => (show.length ? `\n### ${title}\n${body()}\n` : '');
  return [
    part('5.1. Thành phần và trách nhiệm', components, () => `${table(['Thành phần', 'Trách nhiệm', 'Phụ thuộc vào'], components.map((c) => [c.name, c.responsibility, c.dependsOn.join(', ')]))}\n\n${componentDiagram(components)}`),
    part('5.2. Mô hình dữ liệu', entities, () => table(['Bảng', 'Cột chính', 'Quan hệ và ràng buộc'], entities.map((e) => [e.name, e.fields.join(', '), e.relations.join('; ')]))),
    part('5.3. Đường đi của một thao tác', dataFlow, () => dataFlow.map((s, i) => `${i + 1}. ${s}`).join('\n')),
    part('5.4. Triển khai và vận hành', deployment, () => bullets(deployment)),
    part('5.5. Phương án đã cân nhắc nhưng không chọn', alternatives, () => table(['Phương án', 'Lý do không chọn'], alternatives.map((a) => [a.option, a.reason]))),
  ].join('');
}

function risksMd(risks) {
  if (!risks.length) return NONE;
  return [
    'Điểm rủi ro = khả năng xảy ra (1 đến 3) × mức ảnh hưởng (1 đến 3). Từ 6 là Cao, từ 3 là Trung bình, còn lại là Thấp.',
    '',
    table(
      ['Mã', 'Rủi ro', 'Nhóm', 'Khả năng', 'Ảnh hưởng', 'Điểm', 'Mức', 'Cách giảm', 'Khi đã xảy ra', 'Người theo dõi', 'Liên quan'],
      risks.map((r) => [r.id, r.title, r.category, r.probability, r.impact, r.score, LEVELS[r.level], r.mitigation, r.contingency, r.owner, r.refs.join(', ')])
    ),
  ].join('\n');
}

function testsMd(doc) {
  if (!doc.testCases.length) return NONE;
  const one = (t) =>
    [
      `#### ${t.id}: ${t.title}`,
      `- **Loại:** ${t.type}. **Ưu tiên:** ${LEVELS[t.priority]}. **Kiểm yêu cầu:** ${t.refs.join(', ') || 'toàn hệ thống'}`,
      ...(t.derived ? ['- **Lưu ý:** khung do hệ thống tự thêm để không sót yêu cầu, cần điền dữ liệu cụ thể trước khi chạy.'] : []),
      ...(t.precondition ? [`- **Điều kiện trước:** ${t.precondition}`] : []),
      ...(t.data ? [`- **Dữ liệu thử:** ${t.data}`] : []),
      '- **Các bước:**',
      ...t.steps.map((s, i) => `  ${i + 1}. ${s}`),
      `- **Kết quả mong đợi:** ${t.expected}`,
    ].join('\n');
  const matrix = table(['Loại', 'Mã', 'Tên', 'Test case'], traceMatrix(doc).map((r) => [r.kind, r.id, r.name, r.tests.join(', ') || '**CHƯA CÓ**']));
  return `### 10.1. Danh sách test case\n${doc.testCases.map(one).join('\n\n')}\n\n### 10.2. Ma trận truy vết yêu cầu\n${matrix}`;
}

/**
 * Xuất SpecSession thành Bản đặc tả phần mềm chuẩn Markdown (kế thừa cấu trúc spec-kit + ProductSpec).
 */
export class MarkdownExporter extends ISpecExporter {
  export(session) {
    const doc = session.document;
    const actorsMd = doc.actors.length ? doc.actors.map((a) => `- ${a}`).join('\n') : '- *(Chưa xác định)*';
    const featuresMd = doc.features.length ? doc.features.map((f, i) => `${i + 1}. ${f}`).join('\n') : '- *(Chưa xác định)*';
    const rulesMd = doc.businessRules.length
      ? doc.businessRules.map(ruleMd).join('\n')
      : '- *(Chưa có quy tắc nghiệp vụ)*';
    const useCasesMd = doc.useCases.length ? doc.useCases.map(useCaseMd).join('\n\n') : '*(Chưa sinh Use Case chi tiết)*';
    const skipped = doc.detailLevel ? `- *(Không có trong mức chi tiết đã chọn: ${doc.detailLevel})*` : '- *(Chưa xác định)*';
    const apisMd = doc.apiEndpoints.length ? doc.apiEndpoints.map((a) => `- \`${a}\``).join('\n') : skipped;
    const nfrMd = doc.nonFunctionalRequirements.length
      ? doc.nonFunctionalRequirements.map((n, i) => `- **${numbered('NFR', i)}.** ${n}`).join('\n')
      : '- *(Chưa xác định)*';
    const decisionsMd = session.decisions.length
      ? session.decisions
          .map((d) => `| Bước ${d.stepNumber} | ${cell(d.question)} | **${d.selectedKey}.** ${cell(d.selectedLabel)} |`)
          .join('\n')
      : '| - | Chưa có quyết định | - |';

    const needLine = (n) => `- **${n.label}:** ${n.text}${n.quotes.length ? ` (căn cứ: ${n.quotes.map((q) => `“${q}”`).join(', ')})` : ''}`;
    const group = (title, lines) => (lines.length ? `\n**${title}**\n${lines.join('\n')}\n` : '');
    const needsMd = [
      group('Khách đã xác nhận:', doc.customerNeeds.filter((n) => n.confirmed).map((n) => `- **${n.label}:** ${n.text}`)),
      group('Khách đã nói rõ:', doc.clarifications.map((c) => `- **${c.label}:** ${c.text}`)),
      group('Hệ thống dự đoán, cần khách xác nhận:', doc.customerNeeds.filter((n) => !n.confirmed).map(needLine)),
    ].join('');

    return `# BẢN ĐẶC TẢ PHẦN MỀM — ${doc.projectTitle}

- **Mã phiên:** \`${session.id}\`
- **Trạng thái:** \`${session.status}\` (Số vòng AI Judge: ${session.judgeRounds})
- **Ý tưởng ban đầu:** ${session.rawIdea}
- **Mục đích bản đặc tả:** ${doc.specPurpose || '*(Chưa xác định)*'}
- **Khi thiếu thông tin:** ${doc.missingInfoPolicy || '*(Chưa xác định)*'}

### Cách hiểu ý tưởng đã xác nhận
${doc.understanding || '*(Chưa xác nhận)*'}
${doc.keyProblems.length ? `\n**Vấn đề chính:**\n${doc.keyProblems.map((p) => `- ${p}`).join('\n')}\n` : ''}${needsMd ? `\n### Mong muốn của khách\n${needsMd}` : ''}
---

## 1. Phạm vi hệ thống (Scope)
${doc.scope || '*(Chưa xác định)*'}

## 2. Tác nhân sử dụng (Actors)
${actorsMd}

## 3. Chức năng cốt lõi (Features)
${featuresMd}

## 4. Quy tắc nghiệp vụ (Business Rules)
${rulesMd}

## 5. Kiến trúc & Lưu trữ dữ liệu
- **Kiến trúc đề xuất:** ${doc.architectureChoice || '*(Chưa chọn)*'}
- **Lý do lựa chọn:** ${doc.architectureRationale || '*(Chưa có)*'}
- **Lưu trữ dữ liệu:** ${doc.dataStorageChoice || '*(Chưa chọn)*'}
${architectureMd(doc.architecture)}
## 6. Đặc tả Use Case & Tiêu chí kiểm thử
${useCasesMd}

## 7. API & Giao diện dự kiến
### API Endpoints
${apisMd}

### Màn hình chính
${doc.uiScreens.length ? doc.uiScreens.map((s) => `- ${s}`).join('\n') : skipped}

## 8. Yêu cầu phi chức năng (NFR)
${nfrMd}

## 9. Đánh giá rủi ro (Risk Assessment)
${risksMd(doc.risks)}

## 10. Test case và truy vết yêu cầu
${testsMd(doc)}

## 11. Lịch sử quyết định (Decision Trace)
| Bước | Câu hỏi làm rõ | Lựa chọn của người dùng |
| :---: | :--- | :--- |
${decisionsMd}
`;
  }
}
