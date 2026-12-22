<?php
declare(strict_types=1);

// Chạy: npm run test:server (cần PHP >= 8.1 có pdo_sqlite và mbstring).
require __DIR__ . '/../../api/ProjectArchive.php';

$failed = 0;
function check(string $name, mixed $actual, mixed $expected): void
{
    global $failed;
    $ok = $actual === $expected;
    $failed += $ok ? 0 : 1;
    echo $ok ? "ok   $name\n" : "FAIL $name: " . var_export($actual, true) . "\n";
}

const OWNER = 'ma-chu-trang-1';
const T1 = '2026-12-22T01:00:00Z';
const T2 = '2026-12-22T02:00:00Z';
$file = sys_get_temp_dir() . '/specsoft-' . bin2hex(random_bytes(6)) . '.sqlite';
$store = fn () => new ProjectStore($file);
$env = ['OWNER_CODE' => OWNER, 'ACCESS_CODE' => 'ma-cua-ca-nhom'];
$archive = new ProjectArchive($env, $store);
$session = fn (array $changes = []) => json_encode($changes + [
    'id' => 'spec-1797910802578-mgzqi', 'rawIdea' => 'Tiệm tạp hóa', 'currentStep' => 1, 'status' => 'IN_PROGRESS',
    'document' => ['projectTitle' => 'Sổ nợ', 'actors' => []],
]);
$get = fn (string $code, string $id = '') => $archive->handle('GET', $code, $id, '', T2);
$post = fn (string $body, string $now = T1) => $archive->handle('POST', '', '', $body, $now);

check('Chưa có dự án thì danh sách rỗng', $get(OWNER), [200, ['projects' => []]]);
check('Lưu không cần mã', $post($session()), [200, ['saved' => true]]);
check('Lưu lại cùng mã phiên', $post($session(['currentStep' => 8, 'status' => 'FINALIZED']), T2)[0], 200);
$rows = $get(OWNER)[1]['projects'];
check('Chỉ một dòng, giữ ngày tạo, đổi ngày cập nhật', [count($rows), $rows[0]['currentStep'], $rows[0]['createdAt'], $rows[0]['updatedAt']], [1, 8, T1, T2]);
check('Danh sách không kèm nội dung đầy đủ', isset($rows[0]['session_json']), false);
check('Mở lại đủ nội dung', $get(OWNER, 'spec-1797910802578-mgzqi')[1]['session']->document->projectTitle, 'Sổ nợ');
check('Danh sách rỗng trong JSON vẫn là mảng', json_encode($get(OWNER, 'spec-1797910802578-mgzqi')[1]['session']->document->actors), '[]');
check('Không có dự án đó', $get(OWNER, 'spec-0')[0], 404);

foreach (['', 'sai', 'ma-cua-ca-nhom'] as $code) {
    check("Mã '$code' không xem được danh sách", $get($code), [401, ['error' => 'owner_code']]);
    check("Mã '$code' không xem được dự án", $get($code, 'spec-1797910802578-mgzqi')[0], 401);
}
foreach ([['OWNER_CODE' => ''], ['OWNER_CODE' => 'ngan'], ['OWNER_CODE' => 'ma-cua-ca-nhom']] as $change) {
    $weak = new ProjectArchive($change + $env, $store);
    check("OWNER_CODE='{$change['OWNER_CODE']}' coi như chưa cài", $weak->handle('GET', $change['OWNER_CODE'], '', '', T1)[0], 503);
}

foreach (['x', '[]', $session(['id' => '../x']), $session(['rawIdea' => ['x']]), $session(['currentStep' => 9]), $session(['status' => 'X']), $session(['document' => null])] as $bad) {
    check('Từ chối dữ liệu lạ: ' . substr($bad, 0, 40), $post($bad)[0], 400);
}
check('Quá lớn', $post(str_repeat('x', ProjectArchive::MAX_BODY_BYTES + 1))[0], 413);
check('Không có quyền xóa hay sửa qua phương thức khác', $archive->handle('DELETE', OWNER, 'spec-1797910802578-mgzqi', '', T1)[0], 405);
check('Dấu nháy trong ý tưởng không làm hỏng câu lệnh', $post($session(['id' => 'spec-1797910802579-a', 'rawIdea' => "x'); DROP TABLE projects;--"]))[0], 200);

for ($i = 0; $i < 298; $i++) {
    $post($session(['id' => "spec-1797910900000-n$i"]));
}
check('Hết lượt tạo mới trong ngày', $post($session(['id' => 'spec-1797910900001-moi'])), [429, ['error' => 'limit']]);
check('Dự án cũ vẫn lưu tiếp được', $post($session())[0], 200);
check('Ngày hôm sau tạo mới được', $post($session(['id' => 'spec-1797910900001-moi']), '2026-12-23T00:00:00Z')[0], 200);
$broken = new ProjectArchive($env, fn () => new ProjectStore('/khong/co/du-an.sqlite'));
check('Không mở được cơ sở dữ liệu thì báo lỗi gọn', $broken->handle('POST', '', '', $session(), T1), [503, ['error' => 'storage']]);

unlink($file);
echo $failed ? "$failed lỗi\n" : "Đạt tất cả\n";
exit($failed ? 1 : 0);
