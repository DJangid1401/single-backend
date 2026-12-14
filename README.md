# Unified ERP Node.js + MongoDB Backend

Single Express + Mongoose + Redux backend structured with **MVC architecture** (`src/models`, `src/views`, `src/controllers`, `src/routes`, `src/services`, `src/store`) serving all 5 ERP applications across **4 isolated company MongoDB databases**:

- **Siona Plasto (`siona`)** — `MONGODB_URI_SIONA` (`siona_erp`): Plant settings, raw powder FIFO (`PowderBag`, `PowderIssue`), `Product`, `ProductionOrder`, `Sale`, `Shipment`, plus Master Dashboard control-plane entities (`Company`, `CompanyAppLinks`, `Task`).
- **Swati Enterprise (`swati`)** — `MONGODB_URI_SWATI` (`swati_erp`): `ErpSetting`, `InventoryBag`, `Product`, `ProductionOrder`, `SalesInvoice`, `Shipment`, `StockMovement`.
- **Sudhi Impex (`sudhi`)** — `MONGODB_URI_SUDHI` (`sudhi_erp`): `Setting`, `Product`, `Bag`, `Order`, `Shipment`, `Invoice`, `Movement`.
- **Vilaano (`vilaano`)** — `MONGODB_URI_VILAANO` (`vilaano_erp`): `Customer`, `FollowUp`, `SampleRequest`, `EcomOrder`, `InventoryBag`, `InventorySetting`, `Order`, `Product`, `Sale`, `StockMovement`, `TransitShipment`, plus `CustomerLead` and `CustomerActivity`.
- **ERP Dashboard QR Entities**: `QrProduct`, `InwardBatch`, `QRBagUnit`, `MovementLog`, `QRSettings` live inside each company's respective database (`company_code` routed automatically via `/api/v1/dashboard/entities/:entity`).

## Switching to Dedicated Databases Later

Currently `.env` connects `siona` (`siona_erp`) to MongoDB Atlas and `swati`, `sudhi`, and `vilaano` (`swati_erp`, `sudhi_erp`, `vilaano_erp`) to local MongoDB on `127.0.0.1:27017`. When remote URIs are ready, update `MONGODB_URI_SWATI`, `MONGODB_URI_SUDHI`, and `MONGODB_URI_VILAANO` in `.env` and restart the server.

## Scripts

- `npm start` — Start clustered API server (`src/server.js`, multi-worker via `node:cluster`)
- `npm run dev` — Start clustered API server with `--watch`
- `npm run seed` — Idempotently seed dummy data into all 4 databases
- `npm run seed:fresh` — Wipe and re-seed all 4 databases

### Cluster Scaling
Configured in `.env`:
- `CLUSTER_ENABLED=true`
- `CLUSTER_WORKERS=4` (`0` automatically spawns 1 worker per CPU core via `os.availableParallelism()`)

## Key Endpoints

- `GET /health` — Server + live status of all 4 MongoDB connections
- `GET /api/v1/meta` — Entity registry per database
- `GET /api/v1/dashboard/summary` — Cross-DB live KPIs across Siona, Swati, Sudhi, Vilaano
- `POST /api/v1/auth/login` & `POST /api/v1/auth/register` & `GET /api/v1/auth/me`
- `GET/POST/PATCH/DELETE /api/v1/:company/entities/:entity` (`company` = `siona | swati | sudhi | vilaano | dashboard`)
- `POST /api/v1/siona/workflows/*`, `/api/v1/vilaano/workflows/*`, `/api/v1/swati/workflows/*`, `/api/v1/sudhi/workflows/*`
- `POST /api/v1/sync/send-order-to-siona` & `POST /api/v1/sync/push-step-update`

## Seeded Accounts (Password: `Password@123`)

- `admin@siona.erp` (`SIONA`, `admin`) / `operator@siona.erp` (`SIONA`, `user`)
- `admin@swati.erp` (`SWATI`, `admin`) / `sales@swati.erp` (`SWATI`, `user`)
- `admin@sudhi.erp` (`SUDHI`, `admin`) / `dispatch@sudhi.erp` (`SUDHI`, `user`)
- `admin@vilaano.erp` (`VILAANO`, `admin`) / `crm@vilaano.erp` (`VILAANO`, `user`)
