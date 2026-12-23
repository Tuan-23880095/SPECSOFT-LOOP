<?php
declare(strict_types=1);

// Chạy: npm run test:server (cần PHP >= 8.1, không gọi mạng).
require __DIR__ . '/../../api/EnvFile.php';
require __DIR__ . '/../../api/GeminiGateway.php';

$failed = 0;
function check(string $name, mixed $actual, mixed $expected): void
{
    global $failed;
    $ok = $actual === $expected;
    $failed += $ok ? 0 : 1;
    echo $ok ? "ok   $name\n" : "FAIL $name: " . var_export($actual, true) . "\n";
}

$dir = sys_get_temp_dir() . '/specsoft-' . bin2hex(random_bytes(6));
mkdir($dir);
const CODE = 'ma-thu-nghiem-1';
const DAY = '2026-12-22';
$env = ['GEMINI_API_KEY' => 'bi-mat', 'ACCESS_CODE' => CODE, 'DAILY_LIMIT' => '2'];
$prompt = fn (string $task) => json_encode(['prompt' => "Bạn là hệ thống SPECSOFT LOOP. Nhiệm vụ: $task.\nDữ liệu"]);
$good = $prompt('step_2_apply');
$reply = json_encode(['candidates' => [['content' => ['parts' => [['text' => 'nghĩ', 'thought' => true], ['text' => '{"actors":["A"]}']]]]]]);

$calls = [];
$make = function (array $env, int $status = 200, ?string $body = null, string $counter = 'dem') use ($dir, $reply, &$calls) {
    return new GeminiGateway($env, new DailyCounter("$dir/$counter"), function (...$args) use ($status, $body, $reply, &$calls) {
        $calls[] = $args;
        return [$status, $body ?? $reply];
    });
};

file_put_contents("$dir/.env", "\xEF\xBB\xBFGEMINI_API_KEY = \"a=b\"\r\n# ghi chú\r\nACCESS_CODE=xyz\r\n");
check('Đọc .env có BOM, nháy, xuống dòng kiểu Windows', EnvFile::read("$dir/.env"), ['GEMINI_API_KEY' => 'a=b', 'ACCESS_CODE' => 'xyz']);
check('Không có .env thì rỗng', EnvFile::read("$dir/khong-co"), []);

check('Chỉ nhận POST', $make($env)->handle('GET', CODE, $good, DAY)[0], 405);
check('Chưa có key', $make(['GEMINI_API_KEY' => ''] + $env)->handle('POST', CODE, $good, DAY), [503, ['error' => 'not_configured']]);
check('Mã trống trong .env không thành mở cửa', $make(['ACCESS_CODE' => ''] + $env)->handle('POST', '', $good, DAY)[0], 503);
check('Mã quá ngắn', $make(['ACCESS_CODE' => '123'] + $env)->handle('POST', '123', $good, DAY)[0], 503);
check('Sai mã', $make($env)->handle('POST', 'sai', $good, DAY), [401, ['error' => 'access_code']]);
check('Quá lớn', $make($env)->handle('POST', CODE, str_repeat('x', GeminiGateway::MAX_BODY_BYTES + 1), DAY)[0], 413);
foreach (['không phải json', '"chuỗi"', '{"prompt":["x"]}', '{"prompt":"Viết thơ"}', $prompt('viet_tho')] as $bad) {
    check("Từ chối yêu cầu lạ: $bad", $make($env)->handle('POST', CODE, $bad, DAY)[0], 400);
}
check('Các yêu cầu bị từ chối không gọi Gemini', count($calls), 0);

check('Trả phần chữ, bỏ phần suy nghĩ', $make($env)->handle('POST', CODE, $good, DAY), [200, ['text' => '{"actors":["A"]}']]);
check('Key nằm ở header, không ở địa chỉ', [str_contains($calls[0][0], 'bi-mat'), $calls[0][1]], [false, 'bi-mat']);
check('Lượt thứ hai còn được', $make($env)->handle('POST', CODE, $good, DAY)[0], 200);
check('Hết lượt trong ngày', $make($env)->handle('POST', CODE, $good, DAY), [429, ['error' => 'daily_limit']]);
check('Hết lượt thì không gọi Gemini', count($calls), 2);
check('Sang ngày mới đếm lại', $make($env)->handle('POST', CODE, $good, '2026-12-23')[0], 200);
foreach (['plan_risks', 'plan_tests'] as $task) {
    check("Nhận nhiệm vụ $task", $make($env, counter: $task)->handle('POST', CODE, $prompt($task), DAY)[0], 200);
}
check('Không ghi được bộ đếm thì không gọi', $make($env, counter: 'khong/co')->handle('POST', CODE, $good, DAY)[0], 503);

foreach ([400 => 'gemini_rejected', 403 => 'gemini_rejected', 429 => 'gemini_quota', 500 => 'gemini_unavailable', 0 => 'gemini_unavailable'] as $status => $error) {
    $res = $make($env, $status, 'API key bi-mat not valid', "loi-$status")->handle('POST', CODE, $good, DAY);
    check("Google báo $status, không lộ chi tiết", $res, [502, ['error' => $error]]);
}

array_map('unlink', array_merge(glob("$dir/*"), ["$dir/.env"]));
rmdir($dir);
echo $failed ? "$failed lỗi\n" : "Đạt tất cả\n";
exit($failed ? 1 : 0);
