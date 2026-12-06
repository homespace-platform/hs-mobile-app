<div align="center">

# HomeSpace Mobile

**The HomeSpace app for Android and iOS, with feature parity to the web.**

**English** · [Tiếng Việt](README.vi.md)

![Expo 54](https://img.shields.io/badge/Expo%2054-2563eb?style=flat-square) ![React Native 0.81](https://img.shields.io/badge/React%20Native%200.81-2563eb?style=flat-square) ![TypeScript](https://img.shields.io/badge/TypeScript-2563eb?style=flat-square) ![NativeWind](https://img.shields.io/badge/NativeWind-2563eb?style=flat-square) ![Last commit](https://img.shields.io/github/last-commit/homespace-platform/hs-mobile-app?style=flat-square&label=last%20commit) ![Commits](https://img.shields.io/github/commit-activity/t/homespace-platform/hs-mobile-app?style=flat-square&label=commits)

</div>

---

## Overview

A cross-platform mobile client built with Expo and React Native. It mirrors the web experience: search and favourites, viewing appointments, rental requests, contracts, payments, chat with voice/video calls, news, notifications and landlord management screens.

## Key features

- **Discovery** — search, collections, listing details, saved listings.
- **Appointments** — two-step booking, month/week calendar and list view for tenants and landlords.
- **Rental and payments** — requests, deposits, invoices, payment proofs.
- **Management** — listing drafts, branch overview, dashboards.
- **Chat, calls and push** — Agora calls and push notifications.

## Role in the platform

| | |
|---|---|
| **Port / endpoint** | `Metro 8081 (dev)` |
| **Depends on** | API Gateway, Keycloak, Notification WebSocket, Firebase |
| **Used by** | End users (Android / iOS) |
| **Deployment** | EAS / local Android build |

### Architecture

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

## Tech stack

| Layer | Technology |
|---|---|
| Language | TypeScript 5 |
| Framework | Expo SDK 54, React Native 0.81, React 19 |
| Styling | NativeWind (Tailwind CSS 3) |
| Media | react-native-agora |

## Getting started

**Prerequisites:** Node.js ≥ 22, Android Studio or the Expo Go / dev-client app on a device.

**Run locally**

```bash
cp .env.example .env
npm install
npm start                 # Expo Go
npm run start:dev-client  # development build
```

**Test and build**

```bash
npm run typecheck
npm run lint
npm run test:api
```

## Configuration

`EXPO_PUBLIC_*` variables (see `.env.example`): Keycloak, gateway base URL, Android emulator host, web base URL and realtime origin. Android signing values (`ANDROID_KEYSTORE_*`) are for release builds only and must never be committed.

## Project structure

| Path | Description |
|---|---|
| `src/screens/` | Screens |
| `src/features/` | Feature modules |
| `src/services/` | Gateway API clients |
| `src/lib/` | Helpers and view models |
| `tests/` | Node tests |
| `docs/` | Run and build guides |

## Documentation

- [Run guide (Vietnamese)](docs/huong-dan-chay-mobile.md)
- [Build guide (Vietnamese)](docs/huong-dan-build-mobile.md)
- [Original development notes and API coverage](docs/DEV_NOTES.md)

## Related repositories

[`hs-web-app`](https://github.com/homespace-platform/hs-web-app) · [`hs-gateway-server`](https://github.com/homespace-platform/hs-gateway-server) · [`hs-notification-service`](https://github.com/homespace-platform/hs-notification-service)

---

<div align="center">

Part of **[HomeSpace Platform](https://github.com/homespace-platform)**

</div>
