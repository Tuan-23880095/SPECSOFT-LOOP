<?php
declare(strict_types=1);

require __DIR__ . '/EnvFile.php';
require __DIR__ . '/GeminiGateway.php';

// Trên Hostinger, file này nằm ở <tên miền>/public_html/public_html/specsoft-loop/api,
// còn dữ liệu riêng ở <tên miền>/specsoft-loop-data, là nơi không có địa chỉ web nào trỏ tới.
$dataDir = getenv('SPECSOFT_DATA_DIR') ?: dirname(__DIR__, 4) . '/specsoft-loop-data';

$send = function (string $url, string $apiKey, string $body): array {
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $apiKey],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 55,
    ]);
    $reply = curl_exec($curl);
    return $reply === false ? [0, ''] : [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $reply];
};

$gateway = new GeminiGateway(EnvFile::read($dataDir . '/.env'), new DailyCounter($dataDir . '/luot-goi.txt'), $send);
[$status, $answer] = $gateway->handle(
    $_SERVER['REQUEST_METHOD'],
    $_SERVER['HTTP_X_ACCESS_CODE'] ?? '',
    (string) file_get_contents('php://input', false, null, 0, GeminiGateway::MAX_BODY_BYTES + 1),
    (new DateTime('now', new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d')
);

http_response_code($status);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
echo json_encode($answer, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
