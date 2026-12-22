import { ISpecExporter } from '../domain/contracts.js';

/**
 * Xuất SpecSession thành Bản đặc tả phần mềm chuẩn Markdown (kế thừa cấu trúc spec-kit + ProductSpec).
 */
export class MarkdownExporter extends ISpecExporter {
  export(session) {
    const doc = session.document;
    const actorsMd = doc.actors.length ? doc.actors.map((a) => `- ${a}`).join('\n') : '- *(Chưa xác định)*';
    const featuresMd = doc.features.length ? doc.features.map((f, i) => `${i + 1}. ${f}`).join('\n') : '- *(Chưa xác định)*';
    const rulesMd = doc.businessRules.length
      ? doc.businessRules.map((r) => `- **${r.id} (${r.title}):** ${r.statement}`).join('\n')
      : '- *(Chưa có quy tắc nghiệp vụ)*';
    const useCasesMd = doc.useCases.length
      ? doc.useCases
          .map(
            (u) =>
              `### ${u.id}: ${u.name}\n- **Tác nhân:** ${u.actor}\n- **Kích hoạt:** ${u.trigger}\n- **Luồng chính:** ${u.mainFlow}\n- **Tiêu chí chấp nhận (AC):**\n${u.acceptanceCriteria.map((ac) => `  - ${ac}`).join('\n')}`
          )
          .join('\n\n')
      : '*(Chưa sinh Use Case chi tiết)*';
    const apisMd = doc.apiEndpoints.length ? doc.apiEndpoints.map((a) => `- \`${a}\``).join('\n') : '- *(Chưa xác định)*';
    const nfrMd = doc.nonFunctionalRequirements.length
      ? doc.nonFunctionalRequirements.map((n) => `- ${n}`).join('\n')
      : '- *(Chưa xác định)*';
    const decisionsMd = session.decisions.length
      ? session.decisions
          .map((d) => `| Bước ${d.stepNumber} | ${d.question} | **${d.selectedKey}.** ${d.selectedLabel} |`)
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

## 6. Đặc tả Use Case & Tiêu chí kiểm thử
${useCasesMd}

## 7. API & Giao diện dự kiến
### API Endpoints
${apisMd}

### Màn hình chính
${doc.uiScreens.length ? doc.uiScreens.map((s) => `- ${s}`).join('\n') : '- *(Chưa xác định)*'}

## 8. Yêu cầu phi chức năng (NFR)
${nfrMd}

## 9. Lịch sử quyết định (Decision Trace)
| Bước | Câu hỏi làm rõ | Lựa chọn của người dùng |
| :---: | :--- | :--- |
${decisionsMd}
`;
  }
}
