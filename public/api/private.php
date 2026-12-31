<?php
declare(strict_types=1);

/**
 * NZ2508 · 2027 悄悄话 — PHP 云函数（热铁盒网页托管）
 * 访问：/api/private.php   POST JSON：send / view / manage_get / revoke
 * 存储：内置 KV 数据库 private_notes（只能用云函数读写，不写入 data/ 下的静态文件）
 */

date_default_timezone_set('Asia/Shanghai');
\RthRunner\header('Content-Type: application/json; charset=utf-8');
\RthRunner\header('Cache-Control: no-store, max-age=0');
\RthRunner\header('X-Content-Type-Options: nosniff');

const PVT_DB = 'private_notes';
const PVT_ROLES = ['student', 'teacher', 'guest'];
const PVT_MAX_NAME = 24;
const PVT_MAX_CONTENT = 500;
const PVT_TTL_OPTIONS = [0, 1, 7, 30];
const PVT_DEFAULT_TTL = 30;
const PVT_DAY_MS = 86400000;

final class PvtApiError extends Exception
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

function pvt_send(int $status, array $payload): void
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

function pvt_fail(int $status, string $code, string $message): void
{
    pvt_send($status, ['ok' => false, 'error' => ['code' => $code, 'message' => $message]]);
}

function pvt_text_length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return (int) mb_strlen($value, 'UTF-8');
    }
    return (int) preg_match_all('/./us', $value);
}

function pvt_hex(int $bytes): string
{
    return bin2hex(\RthRunner\random_bytes($bytes));
}

function pvt_not_found(): PvtApiError
{
    return new PvtApiError(404, 'NOTE_NOT_FOUND', '这条悄悄话不存在，可能链接不完整或已被删除。');
}

function pvt_role($role): string
{
    if (!is_string($role) || !in_array($role, PVT_ROLES, true)) {
        throw new PvtApiError(422, 'INVALID_ROLE', '请选择有效的身份。');
    }
    return $role;
}

function pvt_name($raw, string $emptyMessage): string
{
    if (!is_string($raw)) {
        throw new PvtApiError(422, 'INVALID_NAME', $emptyMessage);
    }
    $name = trim($raw);
    $compact = preg_replace('/\s+/u', ' ', $name);
    if (is_string($compact)) {
        $name = $compact;
    }
    if ($name === '') {
        throw new PvtApiError(422, 'INVALID_NAME', $emptyMessage);
    }
    if (pvt_text_length($name) > PVT_MAX_NAME) {
        throw new PvtApiError(422, 'INVALID_NAME', '名字不能超过 ' . PVT_MAX_NAME . ' 个字。');
    }
    return $name;
}

function pvt_content($raw): string
{
    if (!is_string($raw)) {
        throw new PvtApiError(422, 'INVALID_CONTENT', '请填写悄悄话内容。');
    }
    $value = str_replace(["\r\n", "\r"], "\n", $raw);
    $cleaned = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value);
    if (is_string($cleaned)) {
        $value = $cleaned;
    }
    $value = trim($value);
    if ($value === '') {
        throw new PvtApiError(422, 'INVALID_CONTENT', '请填写悄悄话内容。');
    }
    if (pvt_text_length($value) > PVT_MAX_CONTENT) {
        throw new PvtApiError(422, 'CONTENT_TOO_LONG', '悄悄话内容不能超过 ' . PVT_MAX_CONTENT . ' 个字。');
    }
    return $value;
}

function pvt_ttl($raw): int
{
    if ($raw === null || $raw === '') {
        return PVT_DEFAULT_TTL;
    }
    if (is_int($raw)) {
        $value = $raw;
    } elseif (is_float($raw) && floor($raw) === $raw) {
        $value = (int) $raw;
    } elseif (is_string($raw) && preg_match('/^\d+$/', $raw)) {
        $value = (int) $raw;
    } else {
        throw new PvtApiError(422, 'INVALID_TTL', '请选择有效的链接有效期。');
    }
    if (!in_array($value, PVT_TTL_OPTIONS, true)) {
        throw new PvtApiError(422, 'INVALID_TTL', '请选择有效的链接有效期。');
    }
    return $value;
}

function pvt_ms($value): ?int
{
    if (is_int($value) && $value > 0) {
        return $value;
    }
    if (is_float($value) && $value > 0) {
        return (int) $value;
    }
    return null;
}

function pvt_state(array $note, int $nowMs): string
{
    if (pvt_ms($note['revokedAt'] ?? null) !== null) {
        return 'revoked';
    }
    $expiresAt = pvt_ms($note['expiresAt'] ?? null);
    if ($expiresAt !== null && $nowMs > $expiresAt) {
        return 'expired';
    }
    return 'ok';
}

function pvt_kv_empty($value): bool
{
    return $value === null || $value === false || $value === '';
}

function pvt_find_note(Database $db, string $token, string $kind): array
{
    $prefix = $kind === 'view' ? 'view_' : 'manage_';
    $field = $kind === 'view' ? 'viewToken' : 'manageToken';
    if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
        throw pvt_not_found();
    }
    $id = $db->get($prefix . $token);
    if (!is_string($id) || $id === '' || !preg_match('/^[a-f0-9]{16}$/', $id)) {
        throw pvt_not_found();
    }
    $raw = $db->get('note_' . $id);
    if (!is_string($raw) || $raw === '') {
        throw pvt_not_found();
    }
    $note = json_decode($raw, true);
    if (!is_array($note)) {
        throw pvt_not_found();
    }
    $stored = isset($note[$field]) && is_string($note[$field]) ? $note[$field] : '';
    if ($stored === '' || !hash_equals($stored, $token)) {
        throw pvt_not_found();
    }
    return $note;
}

function pvt_save_note(Database $db, array $note): void
{
    $id = isset($note['id']) && is_string($note['id']) ? $note['id'] : '';
    if ($id === '') {
        throw new PvtApiError(500, 'INTERNAL_ERROR', '悄悄话记录异常，请稍后再试。');
    }
    $encoded = json_encode($note, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($encoded === false) {
        throw new PvtApiError(500, 'INTERNAL_ERROR', '服务器无法保存这条悄悄话，请稍后再试。');
    }
    $db->set('note_' . $id, $encoded);
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== 'POST') {
        \RthRunner\header('Allow: POST');
        throw new PvtApiError(405, 'METHOD_NOT_ALLOWED', '只支持 POST 请求。');
    }

    $rawBody = \RthRunner\file_get_contents('php://input');
    if ($rawBody === false) {
        $rawBody = '';
    }
    if (strlen($rawBody) > 30000) {
        throw new PvtApiError(413, 'BODY_TOO_LARGE', '请求内容过大。');
    }
    // 平台会把 JSON 请求体直接解析进 $_POST，同时 php://input 可能被转义，
    // 所以先尝试解析原始请求体，失败后再回退到 $_POST。
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $body = $decoded;
    } elseif (is_array($_POST) && $_POST !== []) {
        $body = $_POST;
        if (isset($body['payload']) && is_string($body['payload'])) {
            $decodedPayload = json_decode($body['payload'], true);
            if (is_array($decodedPayload)) {
                $body = $decodedPayload;
            }
        }
    } else {
        throw new PvtApiError(400, 'INVALID_JSON', '请求格式不正确。');
    }

    $action = isset($body['action']) && is_string($body['action']) ? $body['action'] : '';
    $nowMs = (int) round(microtime(true) * 1000);
    $db = new Database(PVT_DB);

    if ($action === 'send') {
        $senderRole = pvt_role($body['senderRole'] ?? null);
        $senderName = pvt_name($body['senderName'] ?? null, '请填写你的名字。');
        $recipientName = pvt_name($body['recipientName'] ?? null, '请填写接收者名字。');
        $content = pvt_content($body['content'] ?? null);
        $ttlDays = pvt_ttl($body['ttlDays'] ?? null);

        $id = '';
        $viewToken = '';
        $manageToken = '';
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $candidateId = pvt_hex(8);
            $candidateView = pvt_hex(16);
            $candidateManage = pvt_hex(16);
            if (
                pvt_kv_empty($db->get('note_' . $candidateId))
                && pvt_kv_empty($db->get('view_' . $candidateView))
                && pvt_kv_empty($db->get('manage_' . $candidateManage))
            ) {
                $id = $candidateId;
                $viewToken = $candidateView;
                $manageToken = $candidateManage;
                break;
            }
        }
        if ($id === '') {
            throw new PvtApiError(500, 'INTERNAL_ERROR', '服务器暂时无法生成链接，请稍后再试。');
        }

        $expiresAt = $ttlDays === 0 ? null : $nowMs + $ttlDays * PVT_DAY_MS;
        $note = [
            'id' => $id,
            'senderName' => $senderName,
            'senderRole' => $senderRole,
            'recipientName' => $recipientName,
            'content' => $content,
            'ttlDays' => $ttlDays,
            'createdAt' => $nowMs,
            'expiresAt' => $expiresAt,
            'viewedAt' => null,
            'revokedAt' => null,
            'viewToken' => $viewToken,
            'manageToken' => $manageToken,
        ];
        $encoded = json_encode($note, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            throw new PvtApiError(500, 'INTERNAL_ERROR', '服务器无法保存这条悄悄话，请稍后再试。');
        }
        $db->set('note_' . $id, $encoded);
        $db->set('view_' . $viewToken, $id);
        $db->set('manage_' . $manageToken, $id);

        pvt_send(201, [
            'ok' => true,
            'data' => [
                'id' => $id,
                'senderName' => $senderName,
                'senderRole' => $senderRole,
                'recipientName' => $recipientName,
                'createdAt' => $nowMs,
                'expiresAt' => $expiresAt,
                'viewToken' => $viewToken,
                'manageToken' => $manageToken,
            ],
        ]);
    }

    if ($action === 'view') {
        $token = isset($body['token']) && is_string($body['token']) ? $body['token'] : '';
        $note = pvt_find_note($db, $token, 'view');
        $state = pvt_state($note, $nowMs);
        $viewedAt = pvt_ms($note['viewedAt'] ?? null);
        if ($state === 'ok' && $viewedAt === null) {
            $viewedAt = $nowMs;
            $note['viewedAt'] = $nowMs;
            pvt_save_note($db, $note);
        }
        $expiresAt = pvt_ms($note['expiresAt'] ?? null);
        pvt_send(200, [
            'ok' => true,
            'data' => [
                'state' => $state,
                'recipientName' => isset($note['recipientName']) ? (string) $note['recipientName'] : '',
                'senderName' => isset($note['senderName']) ? (string) $note['senderName'] : '',
                'senderRole' => isset($note['senderRole']) ? (string) $note['senderRole'] : 'guest',
                'content' => $state === 'ok' && isset($note['content']) ? (string) $note['content'] : '',
                'createdAt' => isset($note['createdAt']) ? (int) $note['createdAt'] : 0,
                'expiresAt' => $expiresAt,
                'viewedAt' => $viewedAt,
            ],
        ]);
    }

    if ($action === 'manage_get') {
        $token = isset($body['token']) && is_string($body['token']) ? $body['token'] : '';
        $note = pvt_find_note($db, $token, 'manage');
        $state = pvt_state($note, $nowMs);
        pvt_send(200, [
            'ok' => true,
            'data' => [
                'state' => $state,
                'recipientName' => isset($note['recipientName']) ? (string) $note['recipientName'] : '',
                'senderName' => isset($note['senderName']) ? (string) $note['senderName'] : '',
                'senderRole' => isset($note['senderRole']) ? (string) $note['senderRole'] : 'guest',
                'content' => $state === 'ok' && isset($note['content']) ? (string) $note['content'] : '',
                'createdAt' => isset($note['createdAt']) ? (int) $note['createdAt'] : 0,
                'expiresAt' => pvt_ms($note['expiresAt'] ?? null),
                'viewedAt' => pvt_ms($note['viewedAt'] ?? null),
                'revokedAt' => pvt_ms($note['revokedAt'] ?? null),
            ],
        ]);
    }

    if ($action === 'revoke') {
        $token = isset($body['token']) && is_string($body['token']) ? $body['token'] : '';
        $note = pvt_find_note($db, $token, 'manage');
        $revokedAt = pvt_ms($note['revokedAt'] ?? null);
        if ($revokedAt === null) {
            $revokedAt = $nowMs;
            $note['revokedAt'] = $nowMs;
            $note['content'] = '';
            pvt_save_note($db, $note);
        } elseif (isset($note['content']) && (string) $note['content'] !== '') {
            $note['content'] = '';
            pvt_save_note($db, $note);
        }
        pvt_send(200, [
            'ok' => true,
            'data' => ['state' => 'revoked', 'revokedAt' => $revokedAt],
        ]);
    }

    throw new PvtApiError(422, 'INVALID_ACTION', '未知操作，请刷新页面后重试。');
} catch (PvtApiError $error) {
    pvt_fail($error->status, $error->errorCode, $error->getMessage());
} catch (Throwable $error) {
    error_log('[nz2508-private] ' . $error->getMessage());
    pvt_fail(500, 'INTERNAL_ERROR', '服务器开小差了，请稍后再试。');
}
