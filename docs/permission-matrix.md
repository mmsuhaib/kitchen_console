# Permission matrix

Every rule here is enforced by the server on each request (`requireRole` in `lib/auth.ts`, and the
transition table in `app/api/orders/[id]/status/route.ts`). The screens only hide buttons a role
cannot use. ✅ = allowed, ❌ = refused with 403, — = not logged in gets 401 everywhere except login.

## Endpoints

| Action | Endpoint | Cashier | Kitchen | Fulfilment | Manager |
|---|---|:-:|:-:|:-:|:-:|
| Sign in | `POST /api/login` | ✅ | ✅ | ✅ | ✅ |
| View menu (incl. disabled items) | `GET /api/menu` | ✅ | ✅ | ✅ | ✅ |
| Create order | `POST /api/orders` | ✅ | ❌ | ❌ | ❌ |
| View kitchen queue | `GET /api/kitchen/queue` | ❌ | ✅ | ✅ | ✅ |
| Mark a line ready | `PATCH /api/orders/{id}/lines/{lineId}` | ❌ | ✅ | ❌ | ❌ |
| Daily report | `GET /api/reports/daily` | ❌ | ❌ | ❌ | ✅ |
| Add category | `POST /api/categories` | ❌ | ❌ | ❌ | ✅ |
| Add menu item | `POST /api/menu-items` | ❌ | ❌ | ❌ | ✅ |
| Change price / name / availability | `PATCH /api/menu-items/{id}` | ❌ | ❌ | ❌ | ✅ |

## Order status changes (`PATCH /api/orders/{id}/status`)

| Move | Cashier | Kitchen | Fulfilment | Manager |
|---|:-:|:-:|:-:|:-:|
| PENDING → ACCEPTED | ❌ | ✅ | ❌ | ❌ |
| ACCEPTED → PREPARING | ❌ | ✅ | ❌ | ❌ |
| PREPARING → READY (all lines ready) | ❌ | ✅ | ❌ | ❌ |
| READY → COMPLETED | ❌ | ❌ | ✅ | ❌ |
| PENDING → CANCELLED | ❌ | ❌ | ❌ | ✅ |
| ACCEPTED → CANCELLED | ❌ | ❌ | ❌ | ✅ |

Any move not in this table (skipping a step, going backwards, leaving COMPLETED or CANCELLED,
cancelling once preparation has begun) is refused with **409** for every role.

## Screens

| Screen | Cashier | Kitchen | Fulfilment | Manager |
|---|:-:|:-:|:-:|:-:|
| `/cashier` | ✅ | — | — | — |
| `/kitchen` | → `/cashier` | ✅ | ✅ | ✅ |
| `/manager/menu`, `/manager/reports` | → `/cashier` | → `/kitchen` | → `/kitchen` | ✅ |

A user opening another role's screen is redirected (→). This is convenience only; the API refuses
the actions regardless.
