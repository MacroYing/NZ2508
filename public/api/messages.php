<?php
declare(strict_types=1);

/**
 * NZ2508 · 2027 新年留言墙 — PHP 云函数（热铁盒网页托管）
 * 访问：/api/messages.php   GET 读取；POST 创建 / 点赞 / 回复
 * 数据：data/annual2027.json（路径相对站点根目录，不带前导斜杠）
 */

date_default_timezone_set('Asia/Shanghai');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');

const NZ_DATA_FILE = 'data/annual2027.json';
const NZ_ROLES = ['student', 'teacher', 'guest'];
const NZ_MAX_NAME = 24;
const NZ_MAX_CONTENT = 1000;
const NZ_MAX_REPLY = 500;

final class NzApiError extends Exception
{
    public int $status;
    public string $errorCode;

    public function __construct(int $status, string $errorCode, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
        $this->errorCode = $errorCode;
    }
}

function nz_send(int $status, array $payload): void
{
    http_response_code($status);
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        http_response_code(500);
        echo '{"ok":false,"error":{"code":"ENCODING_ERROR","message":"服务器无法编码响应。"}}';
        exit;
    }
    echo $json;
    exit;
}

function nz_fail(int $status, string $code, string $message): void
{
    nz_send($status, ['ok' => false, 'error' => ['code' => $code, 'message' => $message]]);
}

function nz_text_length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return (int) mb_strlen($value, 'UTF-8');
    }
    return (int) preg_match_all('/./us', $value);
}

function nz_initial_data(): array
{
    return [
        'meta' => [
            'title' => 'NZ2508 · 2027 新年留言墙',
            'version' => 1,
            'year' => 2027,
            'updatedAt' => date('c'),
        ],
        'messages' => [],
    ];
}

function nz_decode_store(string $raw): array
{
    if (trim($raw) === '') {
        return nz_initial_data();
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || !isset($data['messages']) || !is_array($data['messages'])) {
        throw new NzApiError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
    }
    if (!isset($data['meta']) || !is_array($data['meta'])) {
        $data['meta'] = nz_initial_data()['meta'];
    }
    return $data;
}

function nz_read_store(): array
{
    if (!file_exists(NZ_DATA_FILE)) {
        return nz_initial_data();
    }
    $raw = file_get_contents(NZ_DATA_FILE);
    if ($raw === false) {
        throw new NzApiError(500, 'DATA_READ_FAILED', '读取留言数据失败，请稍后再试。');
    }
    return nz_decode_store($raw);
}

/** @return array{0: int, 1: array} status + payload from the mutator */
function nz_mutate(callable $mutator): array
{
    $handle = @fopen(NZ_DATA_FILE, 'c+');
    if ($handle === false) {
        throw new NzApiError(500, 'DATA_WRITE_FAILED', '无法打开留言数据文件，请检查 data 目录权限。');
    }
    if (!flock($handle, LOCK_EX)) {
        fclose($handle);
        throw new NzApiError(500, 'LOCK_FAILED', '暂时无法锁定留言数据，请稍后再试。');
    }
    try {
        $raw = stream_get_contents($handle);
        $data = nz_decode_store($raw === false ? '' : $raw);
        [$status, $payload] = $mutator($data);
        $data['meta']['updatedAt'] = date('c');
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        if ($encoded === false) {
            throw new NzApiError(500, 'ENCODING_ERROR', '服务器无法保存留言数据。');
        }
        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, $encoded . "\n") === false) {
            throw new NzApiError(500, 'DATA_WRITE_FAILED', '写入留言数据失败，请稍后再试。');
        }
        fflush($handle);
        return [$status, $payload];
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function nz_role($role): string
{
    if (!is_string($role) || !in_array($role, NZ_ROLES, true)) {
        throw new NzApiError(422, 'INVALID_ROLE', '请选择有效的留言身份。');
    }
    return $role;
}

function nz_name($raw): string
{
    if (!is_string($raw)) {
        throw new NzApiError(422, 'INVALID_NAME', '请填写留言者名称。');
    }
    $name = trim($raw);
    if (function_exists('preg_replace')) {
        $compact = preg_replace('/\s+/u', ' ', $name);
        if (is_string($compact)) {
            $name = $compact;
        }
    }
    if ($name === '') {
        throw new NzApiError(422, 'INVALID_NAME', '请填写留言者名称。');
    }
    if (nz_text_length($name) > NZ_MAX_NAME) {
        throw new NzApiError(422, 'NAME_TOO_LONG', '留言者名称不能超过 ' . NZ_MAX_NAME . ' 个字。');
    }
    return $name;
}

function nz_content($raw, int $max, string $field): string
{
    if (!is_string($raw)) {
        throw new NzApiError(422, 'INVALID_CONTENT', '请填写' . $field . '。');
    }
    $value = str_replace(["\r\n", "\r"], "\n", $raw);
    $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value);
    if (is_string($cleaned)) {
        $value = $cleaned;
    }
    $value = trim($value);
    if ($value === '') {
        throw new NzApiError(422, 'INVALID_CONTENT', '请填写' . $field . '。');
    }
    if (nz_text_length($value) > $max) {
        throw new NzApiError(422, 'CONTENT_TOO_LONG', $field . '不能超过 ' . $max . ' 个字。');
    }
    return $value;
}

function nz_find_message(array &$messages, string $id): int
{
    foreach ($messages as $index => $message) {
        if (isset($message['id']) && $message['id'] === $id) {
            return $index;
        }
    }
    throw new NzApiError(404, 'MESSAGE_NOT_FOUND', '这条留言不存在，可能已被删除。');
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $data = nz_read_store();
        nz_send(200, [
            'ok' => true,
            'data' => [
                'messages' => array_values($data['messages']),
                'meta' => $data['meta'],
                'count' => count($data['messages']),
            ],
        ]);
    }

    if ($method !== 'POST') {
        header('Allow: GET, POST');
        throw new NzApiError(405, 'METHOD_NOT_ALLOWED', '只支持 GET 或 POST 请求。');
    }

    $rawBody = file_get_contents('php://input');
    if ($rawBody === false || strlen($rawBody) > 30000) {
        throw new NzApiError(413, 'BODY_TOO_LARGE', '请求内容过大。');
    }
    $body = json_decode($rawBody, true);
    if (!is_array($body)) {
        throw new NzApiError(400, 'INVALID_JSON', '请求格式不正确。');
    }
    $action = isset($body['action']) && is_string($body['action']) ? $body['action'] : '';
    $now = time();
    $iso = date('c', $now);
    $ms = $now * 1000;

    if ($action === 'create') {
        $role = nz_role($body['role'] ?? null);
        $name = nz_name($body['name'] ?? null);
        $content = nz_content($body['content'] ?? null, NZ_MAX_CONTENT, '留言内容');
        $message = [
            'id' => 'm-' . date('YmdHis', $now) . '-' . bin2hex(random_bytes(4)),
            'role' => $role,
            'name' => $name,
            'content' => $content,
            'createdAt' => $iso,
            'createdAtMs' => $ms,
            'likes' => 0,
            'replies' => [],
        ];
        [$status, $payload] = nz_mutate(function (array &$data) use ($message): array {
            $data['messages'][] = $message;
            return [201, ['message' => $message]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'like') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        $liked = true;
        if (array_key_exists('liked', $body)) {
            if (!is_bool($body['liked'])) {
                throw new NzApiError(422, 'INVALID_REQUEST', 'liked 必须是布尔值。');
            }
            $liked = $body['liked'];
        }
        [$status, $payload] = nz_mutate(function (array &$data) use ($id, $liked): array {
            $index = nz_find_message($data['messages'], $id);
            $likes = isset($data['messages'][$index]['likes']) ? (int) $data['messages'][$index]['likes'] : 0;
            $likes = max(0, $likes);
            $nextLikes = $liked ? $likes + 1 : max(0, $likes - 1);
            $data['messages'][$index]['likes'] = $nextLikes;
            return [200, ['id' => $id, 'likes' => $nextLikes, 'liked' => $liked]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    if ($action === 'reply') {
        $id = isset($body['id']) && is_string($body['id']) ? $body['id'] : '';
        if ($id === '') {
            throw new NzApiError(422, 'INVALID_ID', '缺少留言编号。');
        }
        $role = nz_role($body['role'] ?? null);
        $name = nz_name($body['name'] ?? null);
        $content = nz_content($body['content'] ?? null, NZ_MAX_REPLY, '回复内容');
        $reply = [
            'id' => 'r-' . date('YmdHis', $now) . '-' . bin2hex(random_bytes(4)),
            'role' => $role,
            'name' => $name,
            'content' => $content,
            'createdAt' => $iso,
            'createdAtMs' => $ms,
        ];
        [$status, $payload] = nz_mutate(function (array &$data) use ($id, $reply): array {
            $index = nz_find_message($data['messages'], $id);
            if (!isset($data['messages'][$index]['replies']) || !is_array($data['messages'][$index]['replies'])) {
                $data['messages'][$index]['replies'] = [];
            }
            $data['messages'][$index]['replies'][] = $reply;
            return [201, [
                'messageId' => $id,
                'reply' => $reply,
                'replyCount' => count($data['messages'][$index]['replies']),
            ]];
        });
        nz_send($status, ['ok' => true, 'data' => $payload]);
    }

    throw new NzApiError(422, 'INVALID_ACTION', '未知操作，请刷新页面后重试。');
} catch (NzApiError $error) {
    nz_fail($error->status, $error->errorCode, $error->getMessage());
} catch (Throwable $error) {
    error_log('[nz2508] ' . $error->getMessage());
    nz_fail(500, 'INTERNAL_ERROR', '服务器开小差了，请稍后再试。');
}
