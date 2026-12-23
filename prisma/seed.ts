import "dotenv/config";
import { prisma } from "../lib/prisma";
import { hashPassword } from "../lib/password";

const DEMO_PASSWORD = "demo1234";

type SeedLine = { itemName: string; unitPrice: number; quantity: number };

// Total is always calculated from the line snapshots, never typed in.
function totalOf(lines: SeedLine[]): string {
  const cents = lines.reduce(
    (sum, line) => sum + Math.round(line.unitPrice * 100) * line.quantity,
    0,
  );
  return (cents / 100).toFixed(2);
}

async function main() {
  // 1. Delete existing data, children before parents (foreign keys).
  await prisma.$transaction([
    prisma.orderEvent.deleteMany(),
    prisma.orderLine.deleteMany(),
    prisma.order.deleteMany(),
    prisma.menuItem.deleteMany(),
    prisma.category.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  // 2. Users: one per role, all with the demo password.
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const [cashier, , , manager] = await Promise.all([
    prisma.user.create({
      data: { name: "Demo Cashier", email: "cashier@demo.test", passwordHash, role: "CASHIER" },
    }),
    prisma.user.create({
      data: { name: "Demo Kitchen", email: "kitchen@demo.test", passwordHash, role: "KITCHEN" },
    }),
    prisma.user.create({
      data: { name: "Demo Fulfilment", email: "fulfilment@demo.test", passwordHash, role: "FULFILMENT" },
    }),
    prisma.user.create({
      data: { name: "Demo Manager", email: "manager@demo.test", passwordHash, role: "MANAGER" },
    }),
  ]);

  // 3. Two categories, six menu items, one disabled.
  const mains = await prisma.category.create({ data: { name: "Mains" } });
  const drinks = await prisma.category.create({ data: { name: "Drinks" } });

  const chickenRice = await prisma.menuItem.create({
    data: { name: "Chicken Rice", price: "150.00", categoryId: mains.id },
  });
  const beefBurger = await prisma.menuItem.create({
    data: { name: "Beef Burger", price: "200.00", categoryId: mains.id },
  });
  await prisma.menuItem.create({
    data: { name: "Veg Pasta", price: "180.00", categoryId: mains.id, isAvailable: false },
  });
  const lemonade = await prisma.menuItem.create({
    data: { name: "Lemonade", price: "50.00", categoryId: drinks.id },
  });
  const icedCoffee = await prisma.menuItem.create({
    data: { name: "Iced Coffee", price: "90.00", categoryId: drinks.id },
  });
  await prisma.menuItem.create({
    data: { name: "Mango Juice", price: "70.00", categoryId: drinks.id },
  });

  // 4. Pending order: 2 x 150 + 1 x 200 = 500, with name and price snapshots.
  const pendingLines = [
    { menuItemId: chickenRice.id, itemName: chickenRice.name, unitPrice: 150, quantity: 2 },
    { menuItemId: beefBurger.id, itemName: beefBurger.name, unitPrice: 200, quantity: 1 },
  ];
  await prisma.order.create({
    data: {
      reference: "ORD-0001",
      requestId: "seed-request-0001",
      status: "PENDING",
      total: totalOf(pendingLines),
      createdById: cashier.id,
      lines: {
        create: pendingLines.map((line) => ({ ...line, unitPrice: line.unitPrice.toFixed(2) })),
      },
      events: {
        create: [{ actorId: cashier.id, fromStatus: null, toStatus: "PENDING" }],
      },
    },
  });

  // 5. Cancelled order: created by the cashier, cancelled by the manager
  //    before preparation began.
  const cancelledLines = [
    { menuItemId: icedCoffee.id, itemName: icedCoffee.name, unitPrice: 90, quantity: 1 },
    { menuItemId: lemonade.id, itemName: lemonade.name, unitPrice: 50, quantity: 2 },
  ];
  await prisma.order.create({
    data: {
      reference: "ORD-0002",
      requestId: "seed-request-0002",
      status: "CANCELLED",
      total: totalOf(cancelledLines),
      createdById: cashier.id,
      lines: {
        create: cancelledLines.map((line) => ({ ...line, unitPrice: line.unitPrice.toFixed(2) })),
      },
      events: {
        create: [
          { actorId: cashier.id, fromStatus: null, toStatus: "PENDING" },
          { actorId: manager.id, fromStatus: "PENDING", toStatus: "CANCELLED" },
        ],
      },
    },
  });

  console.log("Seed complete: 4 users, 2 categories, 6 menu items, 2 orders.");
  console.log(`All users sign in with password "${DEMO_PASSWORD}".`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
