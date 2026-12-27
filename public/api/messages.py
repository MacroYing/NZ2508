# -*- coding: utf-8 -*-
"""
NZ2508 · 2027 新年留言墙 — Python 云函数（热铁盒网页托管）
访问：/api/messages.py  （.py 后缀必须出现在 URL 中）
GET 读取；POST 创建 / 点赞 / 回复。数据：data/annual2027.json
仅使用内置模块与 request / response / make_response 全局对象。
"""
import datetime
import json
import os
import re

DATA_FILE = "data/annual2027.json"
ROLES = ("student", "teacher", "guest")
MAX_NAME = 24
MAX_CONTENT = 1000
MAX_REPLY = 500
TZ = datetime.timezone(datetime.timedelta(hours=8))


class NzApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code


def nz_now():
    now = datetime.datetime.now(TZ).replace(microsecond=0)
    return now, int(now.timestamp() * 1000)


def nz_iso(now):
    return now.isoformat(timespec="seconds")


def nz_initial_data():
    now, _ = nz_now()
    return {
        "meta": {
            "title": "NZ2508 · 2027 新年留言墙",
            "version": 1,
            "year": 2027,
            "updatedAt": nz_iso(now),
        },
        "messages": [],
    }


def nz_decode(raw):
    if not raw or not str(raw).strip():
        return nz_initial_data()
    try:
        data = json.loads(raw)
    except Exception:
        raise NzApiError(500, "DATA_CORRUPTED", "留言数据文件格式异常，请联系管理员。")
    if not isinstance(data, dict) or not isinstance(data.get("messages"), list):
        raise NzApiError(500, "DATA_CORRUPTED", "留言数据文件格式异常，请联系管理员。")
    if not isinstance(data.get("meta"), dict):
        data["meta"] = nz_initial_data()["meta"]
    return data


def nz_read():
    if not os.path.exists(DATA_FILE):
        return nz_initial_data()
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as file:
            raw = file.read()
    except Exception:
        raise NzApiError(500, "DATA_READ_FAILED", "读取留言数据失败，请稍后再试。")
    return nz_decode(raw)


def nz_write(data):
    now, _ = nz_now()
    meta = data.get("meta")
    if not isinstance(meta, dict):
        meta = {}
        data["meta"] = meta
    meta["updatedAt"] = nz_iso(now)
    try:
        with open(DATA_FILE, "w", encoding="utf-8") as file:
            file.write(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    except Exception:
        raise NzApiError(500, "DATA_WRITE_FAILED", "写入留言数据失败，请稍后再试。")


def nz_role(role):
    if not isinstance(role, str) or role not in ROLES:
        raise NzApiError(422, "INVALID_ROLE", "请选择有效的留言身份。")
    return role


def nz_name(raw):
    if not isinstance(raw, str):
        raise NzApiError(422, "INVALID_NAME", "请填写留言者名称。")
    name = re.sub(r"\s+", " ", raw.strip())
    if not name:
        raise NzApiError(422, "INVALID_NAME", "请填写留言者名称。")
    if len(name) > MAX_NAME:
        raise NzApiError(422, "NAME_TOO_LONG", "留言者名称不能超过 " + str(MAX_NAME) + " 个字。")
    return name


def nz_content(raw, maximum, label):
    if not isinstance(raw, str):
        raise NzApiError(422, "INVALID_CONTENT", "请填写" + label + "。")
    value = raw.replace("\r\n", "\n").replace("\r", "\n")
    value = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value).strip()
    if not value:
        raise NzApiError(422, "INVALID_CONTENT", "请填写" + label + "。")
    if len(value) > maximum:
        raise NzApiError(422, "CONTENT_TOO_LONG", label + "不能超过 " + str(maximum) + " 个字。")
    return value


def nz_find(messages, message_id):
    for index, message in enumerate(messages):
        if isinstance(message, dict) and message.get("id") == message_id:
            return index
    raise NzApiError(404, "MESSAGE_NOT_FOUND", "这条留言不存在，可能已被删除。")


def nz_body():
    body = None
    try:
        body = request.get_json(silent=True)
    except TypeError:
        body = request.get_json()
    if not isinstance(body, dict):
        raise NzApiError(400, "INVALID_JSON", "请求格式不正确。")
    return body


def nz_handle():
    method = (request.method or "GET").upper()
    if method == "GET":
        data = nz_read()
        return 200, {
            "ok": True,
            "data": {
                "messages": data["messages"],
                "meta": data["meta"],
                "count": len(data["messages"]),
            },
        }
    if method != "POST":
        return 405, {"ok": False, "error": {"code": "METHOD_NOT_ALLOWED", "message": "只支持 GET 或 POST 请求。"}}

    body = nz_body()
    action = body.get("action") if isinstance(body.get("action"), str) else ""
    now, now_ms = nz_now()
    iso = nz_iso(now)

    if action == "create":
        message = {
            "id": "m-" + now.strftime("%Y%m%d%H%M%S") + "-" + os.urandom(4).hex(),
            "role": nz_role(body.get("role")),
            "name": nz_name(body.get("name")),
            "content": nz_content(body.get("content"), MAX_CONTENT, "留言内容"),
            "createdAt": iso,
            "createdAtMs": now_ms,
            "likes": 0,
            "replies": [],
        }
        data = nz_read()
        data["messages"].append(message)
        nz_write(data)
        return 201, {"ok": True, "data": {"message": message}}

    if action == "like":
        message_id = body.get("id") if isinstance(body.get("id"), str) else ""
        if not message_id:
            raise NzApiError(422, "INVALID_ID", "缺少留言编号。")
        liked = body.get("liked", True)
        if not isinstance(liked, bool):
            raise NzApiError(422, "INVALID_REQUEST", "liked 必须是布尔值。")
        data = nz_read()
        index = nz_find(data["messages"], message_id)
        current = data["messages"][index].get("likes")
        likes = current if isinstance(current, int) and not isinstance(current, bool) else 0
        likes = max(0, likes)
        next_likes = likes + 1 if liked else max(0, likes - 1)
        data["messages"][index]["likes"] = next_likes
        nz_write(data)
        return 200, {"ok": True, "data": {"id": message_id, "likes": next_likes, "liked": liked}}

    if action == "reply":
        message_id = body.get("id") if isinstance(body.get("id"), str) else ""
        if not message_id:
            raise NzApiError(422, "INVALID_ID", "缺少留言编号。")
        reply = {
            "id": "r-" + now.strftime("%Y%m%d%H%M%S") + "-" + os.urandom(4).hex(),
            "role": nz_role(body.get("role")),
            "name": nz_name(body.get("name")),
            "content": nz_content(body.get("content"), MAX_REPLY, "回复内容"),
            "createdAt": iso,
            "createdAtMs": now_ms,
        }
        data = nz_read()
        index = nz_find(data["messages"], message_id)
        replies = data["messages"][index].get("replies")
        if not isinstance(replies, list):
            replies = []
            data["messages"][index]["replies"] = replies
        replies.append(reply)
        nz_write(data)
        return 201, {
            "ok": True,
            "data": {"messageId": message_id, "reply": reply, "replyCount": len(replies)},
        }

    raise NzApiError(422, "INVALID_ACTION", "未知操作，请刷新页面后重试。")


try:
    nz_status, nz_payload = nz_handle()
except NzApiError as nz_error:
    nz_status, nz_payload = nz_error.status, {
        "ok": False,
        "error": {"code": nz_error.code, "message": str(nz_error)},
    }
except Exception:
    nz_status, nz_payload = 500, {
        "ok": False,
        "error": {"code": "INTERNAL_ERROR", "message": "服务器开小差了，请稍后再试。"},
    }

response = make_response(
    json.dumps(nz_payload, ensure_ascii=False, separators=(",", ":")),
    nz_status,
)
response.headers["Content-Type"] = "application/json; charset=utf-8"
response.headers["Cache-Control"] = "no-store, max-age=0"
response.headers["X-Content-Type-Options"] = "nosniff"
