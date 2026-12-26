// Usage: npm run seed -- manager@email.com  (register that account first)
import { db, client } from './db.js';

try {
  const email = process.argv[2]?.trim();
  const user = email
    ? await db.collection('user').findOne({ email })
    : await db.collection('user').findOne();
  if (!user) {
    throw new Error(
      email
        ? `User "${email}" not found. Register this email in the app first.`
        : 'No registered user found. Register an account first or run: npm run seed -- <email>',
    );
  }
  await db.collection('user').updateOne({ _id: user._id }, { $set: { role: 'manager' } });
  const dish = (name, category, description) => ({ name, category, description });
  await db.collection('packages').insertMany([
    ['Holud Evening Buffet', 'Wedding', 650, 80, [dish('Chicken roast', 'Main course', 'Slow cooked with ghee'), dish('Firni', 'Dessert', 'Served in clay cups')]],
    ['Office Lunch Box', 'Corporate', 320, 25, [dish('Chicken tehari', 'Main course', 'With salad'), dish('Borhani', 'Beverage', 'Spiced yogurt drink')]],
    ['Birthday Spread', 'Birthday', 450, 30, [dish('Vegetable roll', 'Appetizer', 'Crisp fried'), dish('Beef khichuri', 'Main course', 'With pickle')]],
  ].map(([name, category, price, minGuests, menu]) => ({
    name, category, price, minGuests, menu, image: '',
    description: `${category} catering with service staff.`, managerId: user._id.toString(),
  })));
  console.log(`Seeded packages for ${user.email} (role: manager).`);
} finally {
  await client.close();
}
