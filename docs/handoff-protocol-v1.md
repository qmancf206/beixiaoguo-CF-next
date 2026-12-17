# 通用局域网接力协议 v1（Cloudflare 字段契约）

此仓库复用 Android、iOS 15、TV 与 N1 Web 共用的协议 v1 字段。公共 Cloudflare Pages Functions / Workers 无法直接访问用户家庭 LAN 的 mDNS/TCP，因此仅声明接口能力；真实接力必须由同一局域网的 N1 或用户本地助手执行。

## 设备列表 API

`GET /api/v1/tv/devices` 在云端返回空列表及明确能力声明：

```json
{
  "protocol": 1,
  "type": "device_list",
  "devices": [],
  "capabilities": {
    "deviceInfo": "device_info/device_info_ack",
    "playbackAck": "play_ack",
    "localNetworkDiscovery": false,
    "directTcp": false,
    "localBridgeRequired": true
  },
  "message": "公共 Cloudflare 边缘函数无法访问家庭局域网 mDNS/TCP。"
}
```

## 播放交接字段契约

主站浏览器提交给本地桥接器的 HTTP API 使用 snake_case：

```json
{
  "protocol": 1,
  "device_id": "target-stable-device-id",
  "series_id": "series-key",
  "series_title": "短剧名",
  "episode": 5,
  "position_ms": 83000,
  "sender_name": "iPhone 浏览器",
  "sender_device_id": "stable-browser-install-id",
  "sender_device_type": "phone",
  "sender_platform": "ios"
}
```

桥接器在真正的 LAN TCP 链路上转成 JSON-lines `play` / `play_ack`，并使用独立的无副作用 `device_info/device_info_ack` 查询设备型号。所有播放回执按 `transferId` 和目标设备 ID 关联；有 `state` 时，只有 `playing` 为成功。重复请求、失败、取消或超时不得伪报成功。

## 共同边界

- 协议版本 1；UTF-8 JSON 单行最多 8 KiB；集数 1–100000；进度 0 到七天（毫秒）。
- 传递剧集标识、剧名、集数、进度和设备元信息；禁止传媒体签名 URL、播放地址或解密密钥。
- 此仓库并未在 Cloudflare Worker 中实现家庭 LAN 探测。不要把空设备列表/501 能力提示改成虚假的投屏成功；将来需让本地助手提供设备发现与播放回执。

