# Entity relationship diagram

Generated from `prisma/schema.prisma` (migration `20261223092430_init`). GitHub and VS Code render
the Mermaid diagram below.

```mermaid
erDiagram
    User ||--o{ Order : "creates (createdBy)"
    User ||--o{ OrderEvent : "performs (actor)"
    Category ||--o{ MenuItem : contains
    MenuItem ||--o{ OrderLine : "is ordered as"
    Order ||--|{ OrderLine : has
    Order ||--|{ OrderEvent : "has history"

    User {
        Int id PK
        String name
        String email UK
        String passwordHash "scrypt$salt$hash"
        Role role "MANAGER | CASHIER | KITCHEN | FULFILMENT"
    }
    Category {
        Int id PK
        String name UK
    }
    MenuItem {
        Int id PK
        String name
        Decimal price "Decimal(10,2), current price"
        Boolean isAvailable "default true"
        Int categoryId FK
    }
    Order {
        Int id PK
        String reference UK "ORD-0001, shown on receipt"
        String requestId UK "blocks duplicate submits"
        OrderStatus status "default PENDING"
        Decimal total "Decimal(10,2), calculated by server"
        Int createdById FK
        DateTime createdAt
        DateTime acceptedAt "nullable, queue sort key"
        DateTime completedAt "nullable, report day"
    }
    OrderLine {
        Int id PK
        Int orderId FK
        Int menuItemId FK
        String itemName "snapshot at order time"
        Decimal unitPrice "snapshot at order time, Decimal(10,2)"
        Int quantity
        LineStatus status "PENDING | READY"
    }
    OrderEvent {
        Int id PK
        Int orderId FK
        Int actorId FK
        OrderStatus fromStatus "nullable: null on creation"
        OrderStatus toStatus
        DateTime createdAt
    }
```

## Enums

| Enum | Values |
|---|---|
| `Role` | MANAGER, CASHIER, KITCHEN, FULFILMENT |
| `OrderStatus` | PENDING, ACCEPTED, PREPARING, READY, COMPLETED, CANCELLED |
| `LineStatus` | PENDING, READY |

## Keys and indexes that enforce rules

| Constraint | Rule it enforces |
|---|---|
| `Order.requestId` unique | A repeated or simultaneous submit cannot create a second order |
| `Order.reference` unique | Every receipt reference is distinct |
| `Category.name` unique | No two categories with the same name, even if two managers add it at once |
| `User.email` unique | One account per email |
| Foreign keys (`ON DELETE RESTRICT`) | A menu item, user or order that is referenced cannot be deleted, so history is never orphaned |
| Index `(status, acceptedAt)` | Kitchen queue: filter by status, sort by acceptance time |
| Index `(status, completedAt)` | Daily report: completed orders within a day |

## Notes

- `User` is not in the brief's list of models; it is needed for sign-in, permissions and the actor
  on each history row.
- `OrderLine.itemName` and `OrderLine.unitPrice` are copies, not links: they never change after the
  order is created. `MenuItem.price` is today's price. See
  [price-snapshot-design.md](price-snapshot-design.md).
