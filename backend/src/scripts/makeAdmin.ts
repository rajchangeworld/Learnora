/**
 * Give an existing account a staff role:
 *   npm run make-admin -- you@example.com            (super_admin)
 *   npm run make-admin -- teacher@example.com teacher
 * Register the account on the website first.
 */
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ROLES, type Role } from '../modules/users/permissions.js';
import { User } from '../modules/users/user.model.js';

async function main() {
  const [email, role = 'super_admin'] = process.argv.slice(2);
  if (!email || !ROLES.includes(role as Role)) {
    console.error(`Usage: npm run make-admin -- <email> [${ROLES.join('|')}]`);
    process.exit(1);
  }
  await connectDatabase(env.MONGODB_URI);
  const user = await User.findOneAndUpdate({ email: email.toLowerCase() }, { role, status: 'active' }, { new: true });
  if (!user) {
    console.error(`No account found for ${email}. Register on the website first.`);
    process.exitCode = 1;
  } else {
    console.log(`✔ ${user.email} is now ${user.role}. Sign out and back in to pick up the new role.`);
  }
  await disconnectDatabase();
}
main();
