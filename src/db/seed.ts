import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { admins } from './schema.ts';
import { hashPassword } from '../server/adminAuth.ts';

async function seed() {
  const email = (process.env.ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || process.argv[3] || '').trim();

  if (!email || !password) {
    console.error(
      'Usage: ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=StrongPassword123 npm run seed\n' +
        'Or pass as arguments: tsx src/db/seed.ts admin@example.com StrongPassword123'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Password must be at least 8 characters long.');
    process.exit(1);
  }

  const existing = await db.select().from(admins).where(eq(admins.email, email)).limit(1);
  const passwordHash = hashPassword(password);

  if (existing.length > 0) {
    await db.update(admins).set({ passwordHash, role: 'super_admin' }).where(eq(admins.id, existing[0].id));
    console.log(`Updated existing admin account: ${email}`);
  } else {
    await db.insert(admins).values({
      email,
      passwordHash,
      role: 'super_admin',
    });
    console.log(`Created admin account: ${email}`);
  }

  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed script failed:', err);
  process.exit(1);
});
