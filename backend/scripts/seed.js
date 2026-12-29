require('dotenv').config();
const mongoose = require('mongoose');
const Service = require('../models/Service');
const Dependency = require('../models/Dependency');

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  await Service.deleteMany({});
  await Dependency.deleteMany({});

  const services = await Service.insertMany([
    { name: 'Auth API', owner: 'Priya', environment: 'Prod', tier: 'Critical', position: { x: 100, y: 200 } },
    { name: 'User DB', owner: 'Rohan', environment: 'Prod', tier: 'Critical', position: { x: 100, y: 40 } },
    { name: 'Orders API', owner: 'Keerthi', environment: 'Prod', tier: 'High', position: { x: 380, y: 200 } },
    { name: 'Payments API', owner: 'Ananya', environment: 'Prod', tier: 'Critical', position: { x: 660, y: 120 } },
    { name: 'Email Worker', owner: 'Vikram', environment: 'Prod', tier: 'Standard', position: { x: 660, y: 300 } },
  ]);

  const byName = Object.fromEntries(services.map((s) => [s.name, s._id]));

  await Dependency.insertMany([
    { source: byName['User DB'], target: byName['Auth API'] },
    { source: byName['Auth API'], target: byName['Orders API'] },
    { source: byName['Orders API'], target: byName['Payments API'] },
    { source: byName['Orders API'], target: byName['Email Worker'] },
  ]);

  console.log('Seeded 5 services and 4 dependencies.');
  process.exit(0);
};

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});