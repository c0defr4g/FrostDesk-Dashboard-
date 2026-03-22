import { usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { db } from "@workspace/db";

export class Storage {
  async getProduct(productId: string) {
    const result = await db.execute(sql`SELECT * FROM stripe.products WHERE id = ${productId}`);
    return result.rows[0] || null;
  }

  async listProducts(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE active = ${active} LIMIT ${limit} OFFSET ${offset}`
    );
    return result.rows;
  }

  async listProductsWithPrices(active = true, limit = 20, offset = 0) {
    const result = await db.execute(sql`
      WITH paginated_products AS (
        SELECT id, name, description, metadata, active
        FROM stripe.products
        WHERE active = ${active}
        ORDER BY id
        LIMIT ${limit} OFFSET ${offset}
      )
      SELECT
        p.id as product_id,
        p.name as product_name,
        p.description as product_description,
        p.active as product_active,
        p.metadata as product_metadata,
        pr.id as price_id,
        pr.unit_amount,
        pr.currency,
        pr.recurring,
        pr.active as price_active
      FROM paginated_products p
      LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
      ORDER BY p.id, pr.unit_amount
    `);
    return result.rows;
  }

  async getPrice(priceId: string) {
    const result = await db.execute(sql`SELECT * FROM stripe.prices WHERE id = ${priceId}`);
    return result.rows[0] || null;
  }

  async listPrices(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE active = ${active} LIMIT ${limit} OFFSET ${offset}`
    );
    return result.rows;
  }

  async getPricesForProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE product = ${productId} AND active = true`
    );
    return result.rows;
  }

  async getSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  async getUser(id: string) {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
    return user;
  }

  async upsertUser(id: string, email?: string) {
    if (email) {
      const [user] = await db
        .insert(usersTable)
        .values({ id, email })
        .onConflictDoUpdate({ target: usersTable.id, set: { email } })
        .returning();
      return user;
    } else {
      // No email — just ensure the row exists, don't overwrite anything
      await db.insert(usersTable).values({ id }).onConflictDoNothing();
      return this.getUser(id);
    }
  }

  async updateUserStripeInfo(userId: string, stripeInfo: { stripeCustomerId?: string; stripeSubscriptionId?: string }) {
    const [user] = await db.update(usersTable).set(stripeInfo).where(eq(usersTable.id, userId)).returning();
    return user;
  }

  async updateUserPayPalInfo(userId: string, paypalSubscriptionId: string | null) {
    const [user] = await db.update(usersTable).set({ paypalSubscriptionId }).where(eq(usersTable.id, userId)).returning();
    return user;
  }

  async updateUserCryptoPayment(userId: string, cryptoPaymentId: string) {
    const [user] = await db.update(usersTable).set({ cryptoPaymentId }).where(eq(usersTable.id, userId)).returning();
    return user;
  }
}

export const storage = new Storage();
