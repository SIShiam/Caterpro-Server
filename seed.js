// Usage: npm run seed -- manager@email.com  (register that account first)
import { db, client } from './db.js';

try {
  const email = process.argv[2]?.trim();
  const user = email
    ? await db.collection('user').findOne({ email })
    : await db.collection('user').findOne({ role: 'manager' });
  if (!user) {
    throw new Error(
      email
        ? `User "${email}" not found. Register this email in the app first.`
        : 'No manager account found. Register or promote a manager account, then run: npm run seed -- <manager-email>',
    );
  }
  await db.collection('user').updateOne({ _id: user._id }, { $set: { role: 'manager' } });
  const dish = (name, category, description) => ({ name, category, description, image: '' });
  const categories = [
    ['Wedding', 'Holud, walima, and reception menus with staffed buffet service.'],
    ['Corporate', 'Office lunches, meetings, and conference catering.'],
    ['Birthday', 'Party menus with snacks, mains, and desserts.'],
    ['Outdoor', 'Garden events and open-air catering with portable service.'],
    ['Family', 'Home-style menus for family dinners and reunions.'],
    ['Engagement', 'Celebration menus for engagements and anniversaries.'],
    ['Graduation', 'Buffet and snack options for graduation celebrations.'],
    ['Baby Shower', 'Brunch, sweets, and light bites for baby showers.'],
    ['Religious & Community', 'Meal service for community and religious gatherings.'],
    ['Picnic', 'Portable meals and fresh snacks for outdoor groups.'],
  ];
  const catalog = [
    {
      name: 'Holud Evening Buffet', category: 'Wedding', price: 650, minGuests: 80,
      description: 'A festive Bengali buffet for holud evenings, served with buffet setup and event staff.',
      additionalInfo: 'Includes buffet setup, serving staff, and standard cleanup. Share venue access and timing when requesting a booking.',
      menu: [dish('Vegetable spring roll', 'Appetizer', 'Crisp rolls with seasonal vegetables.'), dish('Chicken roast', 'Main course', 'Slow cooked with ghee and warm spices.'), dish('Beef rezala', 'Main course', 'Tender beef in a mild aromatic gravy.'), dish('Polao rice', 'Main course', 'Fragrant basmati rice with whole spices.'), dish('Firni', 'Dessert', 'Chilled rice pudding served in clay cups.'), dish('Borhani', 'Beverage', 'Traditional spiced yogurt drink.')],
    },
    {
      name: 'Reception Signature Feast', category: 'Wedding', price: 850, minGuests: 100,
      description: 'A generous reception menu pairing classic Bengali dishes with a polished buffet service.',
      additionalInfo: 'Menu adjustments can be discussed with the catering partner. Final service timing is confirmed after booking.',
      menu: [dish('Chicken kebab', 'Appetizer', 'Char-grilled chicken with herbs.'), dish('Mutton tehari', 'Main course', 'Slow cooked rice and mutton with aromatic spices.'), dish('Chicken roast', 'Main course', 'Traditional roast with a rich sauce.'), dish('Mixed vegetable bhaji', 'Side', 'Seasonal vegetables cooked with light spices.'), dish('Jorda', 'Dessert', 'Sweet fragrant rice with nuts.'), dish('Mineral water', 'Beverage', 'One bottle per guest.')],
    },
    {
      name: 'Office Lunch Box', category: 'Corporate', price: 320, minGuests: 25,
      description: 'A tidy individual lunch portion for office teams, workshops, and weekday meetings.',
      additionalInfo: 'Individually packed. Please include delivery floor and preferred arrival time in your request.',
      menu: [dish('Chicken tehari', 'Main course', 'Aromatic rice with tender chicken.'), dish('Seasonal salad', 'Side', 'Fresh cucumber, tomato, and greens.'), dish('Borhani', 'Beverage', 'Spiced yogurt drink.'), dish('Mishti', 'Dessert', 'One seasonal sweet per guest.')],
    },
    {
      name: 'Conference Buffet', category: 'Corporate', price: 520, minGuests: 40,
      description: 'A practical buffet for conferences and full-day team events, with vegetarian options included.',
      additionalInfo: 'Service staff and buffet equipment are included. Vegetarian counts can be shared with the booking request.',
      menu: [dish('Vegetable samosa', 'Appetizer', 'Crisp pastry filled with vegetables.'), dish('Chicken pulao', 'Main course', 'Mildly spiced rice with chicken.'), dish('Paneer curry', 'Main course', 'Paneer in a tomato and cashew gravy.'), dish('Mixed salad', 'Side', 'Fresh vegetables with a light dressing.'), dish('Seasonal fruit', 'Dessert', 'Cut fruit platter.'), dish('Tea and coffee', 'Beverage', 'Served during the meal break.')],
    },
    {
      name: 'Birthday Spread', category: 'Birthday', price: 450, minGuests: 30,
      description: 'A relaxed birthday menu with party snacks, a filling main, and a sweet finish.',
      additionalInfo: 'Let the partner know about children’s portions or a cake table in your booking notes.',
      menu: [dish('Vegetable roll', 'Appetizer', 'Crisp fried roll with seasonal vegetables.'), dish('Chicken lollipop', 'Appetizer', 'Spiced chicken pieces, served with sauce.'), dish('Beef khichuri', 'Main course', 'Comforting rice and lentils served with pickle.'), dish('Fresh salad', 'Side', 'Cucumber, tomato, and greens.'), dish('Chocolate brownie', 'Dessert', 'Soft brownie squares.'), dish('Fruit punch', 'Beverage', 'Chilled seasonal fruit drink.')],
    },
    {
      name: 'Garden Party Grill', category: 'Outdoor', price: 560, minGuests: 35,
      description: 'A grill-focused menu for garden parties and open-air celebrations.',
      additionalInfo: 'Outdoor access to a safe food preparation area is required. Setup timing is coordinated with the venue.',
      menu: [dish('Chicken tikka', 'Appetizer', 'Char-grilled chicken with yogurt marinade.'), dish('Grilled vegetables', 'Side', 'Seasonal vegetables cooked over the grill.'), dish('Beef kebab', 'Main course', 'Grilled beef with herbs and spices.'), dish('Flatbread', 'Main course', 'Freshly warmed bread.'), dish('Lemon mint cooler', 'Beverage', 'Citrus and mint drink.'), dish('Caramel pudding', 'Dessert', 'Chilled baked custard.')],
    },
    {
      name: 'Family Dinner Table', category: 'Family', price: 480, minGuests: 20,
      description: 'A home-style dinner menu suited to reunions, anniversaries, and family occasions.',
      additionalInfo: 'Serving style and spice preferences can be discussed with the partner after the booking request.',
      menu: [dish('Chicken soup', 'Appetizer', 'Light soup with vegetables.'), dish('Chicken roast', 'Main course', 'Traditional roast served with gravy.'), dish('Beef bhuna', 'Main course', 'Slow cooked beef with onions and spices.'), dish('Plain polao', 'Main course', 'Fragrant rice with mild seasoning.'), dish('Mixed vegetables', 'Side', 'Seasonal vegetables.'), dish('Firni', 'Dessert', 'Chilled rice pudding.')],
    },
    {
      name: 'Engagement Garden Dinner', category: 'Engagement', price: 590, minGuests: 30,
      description: 'A warm evening buffet for engagement celebrations and milestone anniversaries.',
      additionalInfo: 'Buffet setup and serving staff are included. Share any venue restrictions before confirming.',
      menu: [dish('Chicken satay', 'Appetizer', 'Grilled chicken with a mild peanut dip.'), dish('Fish fry', 'Appetizer', 'Crisp fish with lemon.'), dish('Mutton korma', 'Main course', 'Slow cooked mutton in a mild gravy.'), dish('Vegetable pulao', 'Main course', 'Rice with seasonal vegetables.'), dish('Rasmalai', 'Dessert', 'Soft cheese sweets in chilled milk.'), dish('Lemonade', 'Beverage', 'Fresh lemon drink.')],
    },
    {
      name: 'Graduation Celebration Buffet', category: 'Graduation', price: 420, minGuests: 25,
      description: 'A flexible buffet for graduation parties, with familiar favorites and vegetarian sides.',
      additionalInfo: 'Ask about a compact snack-only setup for shorter events.',
      menu: [dish('Chicken wings', 'Appetizer', 'Oven roasted with a light glaze.'), dish('Vegetable cutlet', 'Appetizer', 'Seasonal vegetables in a crisp coating.'), dish('Chicken biryani', 'Main course', 'Rice layered with spiced chicken.'), dish('Mixed vegetables', 'Side', 'Fresh seasonal vegetables.'), dish('Cupcake', 'Dessert', 'One small cake per guest.'), dish('Lime soda', 'Beverage', 'Chilled lime drink.')],
    },
    {
      name: 'Baby Shower Brunch', category: 'Baby Shower', price: 390, minGuests: 20,
      description: 'A lighter brunch spread with savory bites, fruit, and gentle flavors.',
      additionalInfo: 'Please include allergy and dietary notes in your request so the partner can confirm suitable alternatives.',
      menu: [dish('Mini chicken sandwich', 'Appetizer', 'Soft bread with seasoned chicken.'), dish('Vegetable puff', 'Appetizer', 'Flaky pastry with vegetables.'), dish('Chicken pasta', 'Main course', 'Creamy pasta with grilled chicken.'), dish('Fresh fruit platter', 'Side', 'Seasonal sliced fruit.'), dish('Vanilla pastry', 'Dessert', 'Light cream pastry.'), dish('Iced tea', 'Beverage', 'Fresh brewed tea served chilled.')],
    },
    {
      name: 'Community Meal Service', category: 'Religious & Community', price: 350, minGuests: 50,
      description: 'A straightforward meal service for community gatherings and religious occasions.',
      additionalInfo: 'Vegetarian and special dietary quantities should be included in the booking notes.',
      menu: [dish('Chana chaat', 'Appetizer', 'Chickpeas with herbs and fresh vegetables.'), dish('Chicken curry', 'Main course', 'Mild curry with tender chicken.'), dish('Plain rice', 'Main course', 'Steamed rice.'), dish('Dal', 'Side', 'Lentils simmered with spices.'), dish('Seasonal fruit', 'Dessert', 'One serving per guest.'), dish('Water', 'Beverage', 'Bottled drinking water.')],
    },
    {
      name: 'Family Picnic Pack', category: 'Picnic', price: 300, minGuests: 20,
      description: 'Easy-to-carry meal packs and snacks for day trips, school groups, and family picnics.',
      additionalInfo: 'Packed for transport. Share the departure time and delivery point when requesting a booking.',
      menu: [dish('Chicken sandwich', 'Appetizer', 'Packed sandwich with seasoned chicken.'), dish('Vegetable roll', 'Appetizer', 'Crisp vegetable roll.'), dish('Chicken pulao', 'Main course', 'Mild rice with chicken.'), dish('Cucumber salad', 'Side', 'Fresh cucumber and tomato.'), dish('Brownie', 'Dessert', 'Individually packed brownie.'), dish('Juice box', 'Beverage', 'One juice box per guest.')],
    },
  ];

  const categoriesCollection = db.collection('categories');
  await Promise.all(categories.map(([name, description]) => categoriesCollection.updateOne(
    { name },
    { $setOnInsert: { name, description, image: '', createdAt: new Date() } },
    { upsert: true },
  )));

  const packages = db.collection('packages');
  const managerId = user._id.toString();
  await packages.bulkWrite(catalog.map(pkg => ({
    updateMany: {
      filter: { managerId, name: pkg.name },
      update: { $set: { ...pkg, image: '', managerId } },
      upsert: true,
    },
  })));
  console.log(`Package catalog is ready for ${user.email} (role: manager).`);
} finally {
  await client.close();
}
