<div align="center">

# HomeSpace Mobile

**Ứng dụng HomeSpace cho Android và iOS, tính năng tương đương bản web.**

**Tiếng Việt** · [English](README.md)

![Expo 54](https://img.shields.io/badge/Expo%2054-2563eb?style=flat-square) ![React Native 0.81](https://img.shields.io/badge/React%20Native%200.81-2563eb?style=flat-square) ![TypeScript](https://img.shields.io/badge/TypeScript-2563eb?style=flat-square) ![NativeWind](https://img.shields.io/badge/NativeWind-2563eb?style=flat-square) ![Last commit](https://img.shields.io/github/last-commit/homespace-platform/hs-mobile-app?style=flat-square&label=last%20commit) ![Commits](https://img.shields.io/github/commit-activity/t/homespace-platform/hs-mobile-app?style=flat-square&label=commits)

</div>

---

## Tổng quan

Ứng dụng di động đa nền tảng xây bằng Expo và React Native, tương đương trải nghiệm web: tìm kiếm và yêu thích, lịch xem nhà, yêu cầu thuê, hợp đồng, thanh toán, chat có gọi thoại/video, tin tức, thông báo và màn hình quản lý cho chủ nhà.

## Tính năng chính

- **Khám phá** — tìm kiếm, bộ sưu tập, chi tiết tin, tin đã lưu.
- **Lịch hẹn** — đặt lịch hai bước, lịch tháng/tuần và danh sách cho người thuê và chủ nhà.
- **Thuê và thanh toán** — yêu cầu thuê, đặt cọc, hóa đơn, minh chứng.
- **Quản lý** — nháp tin, tổng quan chi nhánh, dashboard.
- **Chat, gọi và push** — gọi Agora và thông báo push.

## Vai trò trong hệ thống

| | |
|---|---|
| **Cổng / điểm truy cập** | `Metro 8081 (dev)` |
| **Phụ thuộc** | API Gateway, Keycloak, Notification WebSocket, Firebase |
| **Được dùng bởi** | End users (Android / iOS) |
| **Triển khai** | EAS / local Android build |

### Kiến trúc

```mermaid
flowchart LR
    web["Web<br/>Next.js"] & mobile["Mobile<br/>Expo"] & admin["Admin<br/>React + Vite"] --> gw["API Gateway<br/>:8080"]
    gw --> core["Core API<br/>:8081"] & ai["AI Service<br/>:8084"] & chat["Chat<br/>:8082"] & news["News<br/>:8083"] & notif["Notification<br/>:8085"]
    gw -. discovery .-> eureka["Discovery<br/>:8761"]
    kc["Keycloak"] -. JWT .-> gw
    core --> pg[("PostgreSQL")] & redis[("Redis")]
    core --> chain["Smart contracts<br/>Sepolia"]
    ai --> pgv[("pgvector")] & mongo[("MongoDB")]
    ai -. price model .- ml["Machine learning lab"]
    chat & news & notif --> mongo
    core & chat & news & kc --> kafka{{"Kafka"}} --> notif
    classDef cur fill:#2563eb,stroke:#1e3a8a,color:#fff,stroke-width:3px
    class mobile cur
```

## Công nghệ

| Hạng mục | Công nghệ |
|---|---|
| Language | TypeScript 5 |
| Framework | Expo SDK 54, React Native 0.81, React 19 |
| Styling | NativeWind (Tailwind CSS 3) |
| Media | react-native-agora |

## Bắt đầu

**Yêu cầu:** Node.js ≥ 22, Android Studio hoặc app Expo Go / dev-client trên thiết bị.

**Chạy local**

```bash
cp .env.example .env
npm install
npm start                 # Expo Go
npm run start:dev-client  # development build
```

**Kiểm thử và build**

```bash
npm run typecheck
npm run lint
npm run test:api
```

## Cấu hình

Biến `EXPO_PUBLIC_*` (xem `.env.example`): Keycloak, URL gateway, host emulator Android, URL web và realtime origin. Giá trị ký Android (`ANDROID_KEYSTORE_*`) chỉ dùng cho bản release và tuyệt đối không commit.

## Cấu trúc thư mục

| Đường dẫn | Mô tả |
|---|---|
| `src/screens/` | Màn hình |
| `src/features/` | Module tính năng |
| `src/services/` | Client gọi API gateway |
| `src/lib/` | Hàm hỗ trợ và view model |
| `tests/` | Test Node |
| `docs/` | Hướng dẫn chạy và build |

## Tài liệu

- [Hướng dẫn chạy](docs/huong-dan-chay-mobile.md)
- [Hướng dẫn build](docs/huong-dan-build-mobile.md)
- [Ghi chú phát triển gốc và độ phủ API](docs/DEV_NOTES.md)

## Repo liên quan

[`hs-web-app`](https://github.com/homespace-platform/hs-web-app) · [`hs-gateway-server`](https://github.com/homespace-platform/hs-gateway-server) · [`hs-notification-service`](https://github.com/homespace-platform/hs-notification-service)

---

<div align="center">

Thuộc **[Nền tảng HomeSpace](https://github.com/homespace-platform)**

</div>
