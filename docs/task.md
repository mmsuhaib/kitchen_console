# SE-08 — Food Order And Kitchen Fulfilment Console

> Candidate task brief, Software Engineering. Individual assessment, 5 calendar days, suggested effort 12–16 hours.
> Transcribed from the original PDF brief. This document defines the full scope: build only what it asks for.

---

## 1. Project background and objective

A food business needs a web console for receiving orders, managing kitchen preparation and tracking fulfilment.

Develop a working, independently demonstrable prototype that implements the workflows below. Your submission must show the normal business process, enforce the stated restrictions, and recover safely when an operation fails.

## 2. Functional requirements and user workflows

### 2.1 Menu administration

Manager creates categories and menu items with price, name and availability. Cashier browses available items and adds quantities to a cart. Disable unavailable items but also validate them on submission. Price and quantity must be recalculated by the backend; client-supplied totals are not authoritative.

### 2.2 Order intake

Create an order with immutable item names, unit prices and quantities, plus an order reference. Preserve the submitted cart until confirmation and handle repeated submit with a stable request ID. Do not integrate real payments. Show a receipt/summary based on the server-confirmed order and reject items disabled since the cart was loaded.

### 2.3 Kitchen fulfilment

Kitchen sees accepted orders sorted by acceptance time with item quantities and preparation status. Transition Pending to Accepted to Preparing, mark each line ready, then allow Ready only when every required line is ready. Fulfilment records completion; only an authorized actor may cancel before preparation. Show actor/time history for each transition.

### 2.4 Operations reporting

Provide a queue filtered by status and date, highlight orders waiting longest, and show completed order count and revenue for a selected business day. Use stored order snapshots and a documented timezone. Demonstrate a price change after ordering, duplicate submission, a premature Ready action and exclusion of cancelled orders from revenue.

---

## 3. Mandatory implementation scope

1. Build menu/category management with availability and price, plus cart/order creation using server-calculated item snapshots.
2. Implement order lifecycle Pending, Accepted, Preparing, Ready, Completed, Cancelled; enforce allowed actor and transitions.
3. Create kitchen queue sorted by acceptance time, filters and order detail; staff can mark individual line items ready.
4. Prevent orders for disabled items and duplicate order creation; define cancellation rules before preparation begins.
5. Provide daily order counts and revenue based on completed orders, with timezone clearly defined. Simulate payment; do not use real processors.

## 4. Technical design and business rules

- **Required data / configuration model:** Category, MenuItem, Order, OrderLine, OrderEvent; item price/name snapshots, quantity, line status, order status, creation/acceptance timestamps and request ID.
- **Permissions and ownership:** Cashier creates orders; kitchen accepts and prepares; fulfillment marks completed; manager manages menu and pre-preparation cancellation. Server enforces actor permissions.
- **Interface / endpoint contract:**
  - `GET /menu`
  - `POST /orders`
  - `PATCH /orders/{id}/status`
  - `PATCH /orders/{id}/lines/{lineId}`
  - `GET /kitchen/queue`
  - `GET /reports/daily`
- **Validation and business rules:** Recalculate totals from server prices and validate availability; price snapshot fixed at creation. Only when all required lines are ready may the order become Ready; exclude cancelled orders from revenue.

---

## 5. Test data and demonstration setup

Two categories, 6 items, one disabled item; order 2 × 150 and 1 × 200 = 500 units. Change price after submit. Include pending and cancelled orders.

Provide seed data or fixtures and instructions to reset the demonstration environment. Make the stated failure conditions reproducible rather than relying on chance.

## 6. Mandatory acceptance criteria

1. Modifying menu prices after order creation does not change stored totals.
2. A tampered client total is ignored; unavailable items are rejected.
3. Repeated submit or refresh does not create a second order.
4. Order cannot become Ready while mandatory line items are incomplete; dashboard excludes cancelled orders.

## 7. End-to-end demonstration

Attempt forged total, double submit and unavailable menu item. Mark one line ready then attempt premature order-ready transition. Compare daily revenue to completed order snapshots.

For mutation tests, verify the response and persisted database state before and after the operation. For concurrency tests, use two independent requests or sessions; verify the rejected request leaves no partial change. Test authorization through the API as well as the UI.

## 8. Test evidence format

For each acceptance criterion, record the test ID, preconditions, action/input, expected result, actual result and pass/fail. Include commands for automated tests, and explain any manual-only checks. Failed or unfinished tests must be reported.

---

## 9. Technology and assessment boundaries

React/Next.js or equivalent frontend; Node.js/NestJS, Spring Boot, Django/FastAPI or equivalent backend; PostgreSQL/MySQL recommended. Justify alternatives.

Use fictional data and your own code repository. A local runnable solution is sufficient; no paid service, live client access or real customer information is required. Prioritize a complete core workflow over extra features.

## 10. Submission deliverables

Submit a Git repository link with setup instructions, dependency versions, sample credentials, seed or fixture data, assumptions, known limitations, and instructions for running tests. Include a 3–5 minute screen-recorded demonstration of the main workflow and at least one failure scenario.

Task-specific evidence: API contract, price-snapshot design, workflow tests and a sample daily summary.

Include an entity relationship diagram, a short permission matrix, API documentation with example requests/responses, database migrations/seed commands, and a requirement-to-test mapping.

## 11. Assessment criteria

| Criterion | Marks |
|---|---|
| Functional correctness and business rules | 30 |
| Architecture, data model and API design | 20 |
| Security, validation and edge cases | 20 |
| Testing and code maintainability | 20 |
| Documentation and demonstration | 10 |
| **Total** | **100** |

## 12. Review and demonstration conditions

Be ready to explain design choices, demonstrate a fresh setup, and make a small change during the interview. Disclose AI/tool assistance and verify generated code. Do not commit secrets. Incomplete items should be documented rather than hidden.
