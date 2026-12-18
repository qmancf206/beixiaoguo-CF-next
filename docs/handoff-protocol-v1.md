# 通用局域网接力协议 v1：Cloudflare 网页直连电视

CF / CF Next 网页只传剧集标识、剧名、集数、播放进度和设备身份；电视自行解析、获取播放源并播放。不得传媒体 URL、签名地址、解密密钥或视频流，也不要求 N1 中转。

## 浏览器到电视的直接控制通道

标准浏览器网页不能使用原始 TCP Socket 或自动浏览 mDNS；当前 CF 网页采用手动填写地址的本地 HTTP 表单传输：

- 电视需要运行支持浏览器直连的 hongguoTV / hongguoTV-next，并在前台打开设备接力页。页面显示局域网 IPv4、HTTP 端口 38764 和设备编号。
- 用户点击检查电视，浏览器在新窗口向 `http://电视IP:38764/api/v1/tv/device-info?transferId=...` 发起无副作用查询；电视回传 `device_info_ack`，不触发播放。
- 网页以 `application/x-www-form-urlencoded` 直接 POST 到 `http://电视IP:38764/api/v1/tv/handoff`，提交 protocol=1、type=play、transferId、targetDeviceId、seriesId、seriesTitle、episode、positionMs、发送方身份和电视页面显示的 pairingCode。
- 电视校验目标设备 ID、配对码、重复 transferId、集数 1–100000、进度 0–7 天与 8 KiB 请求限额，再调用本机播放器。HTML 回执页用 `window.opener.postMessage` 返回数据；网页仅在 transferId/设备 ID 匹配且 `accepted=true`、`state=playing` 时提示成功。
- 浏览器可能阻止弹窗或本地网络访问。此类情况必须显式报错，不能伪报成功。网页目前不自动扫描 mDNS，由用户填写电视显示的地址和编号。

## Cloudflare 职责边界

`GET /api/v1/tv/devices` 只返回能力声明，不声称边缘函数能扫描家庭局域网。`POST /api/v1/tv/handoff` 返回 `DIRECT_TV_CONNECTION_REQUIRED`，避免把 CF 用作云端控制/媒体代理。实际播放信息由浏览器直接送给电视，**不需要 N1**。

## 原生协议

iOS、Android 与 N1 Go 服务仍可使用 TCP JSON-lines；共用 `device_info/device_info_ack`、`play/play_ack` 协议字段、8 KiB 限额、1–100000 集和 7 天进度上限。网页是同一播放控制字段的 HTTP 表单适配，不传视频内容。
