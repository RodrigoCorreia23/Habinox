import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { orderItems, orders, products } from "@/db/schema";

/** Encomenda pelo número, só se pertencer ao utilizador (senão null, como se não existisse). */
export async function getOrderForUser(number: string, userId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.number, number), eq(orders.userId, userId)));
  if (!order) return null;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.position));
  return { order, items };
}

/**
 * Encomendas do cliente, da mais recente para a mais antiga, com os produtos de
 * cada uma (nome e fotografia principal de hoje, pela ordem da encomenda) para a
 * lista da conta. O preço e o estado vêm da encomenda, nunca do catálogo.
 */
export async function listOrdersForUser(userId: string) {
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));
  if (rows.length === 0) return [];
  const items = await db
    .select({
      orderId: orderItems.orderId,
      quantity: orderItems.quantity,
      name: products.name,
      imageUrl: products.imageUrl,
      imageFocus: products.imageFocus,
    })
    .from(orderItems)
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(
      inArray(
        orderItems.orderId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(orderItems.position));
  return rows.map((row) => {
    const own = items.filter((item) => item.orderId === row.id);
    return {
      ...row,
      items: own.reduce((sum, item) => sum + item.quantity, 0),
      products: own.map(({ name, imageUrl, imageFocus }) => ({ name, imageUrl, imageFocus })),
    };
  });
}
