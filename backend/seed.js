require('dotenv').config();
const mongoose = require('mongoose');
const Service = require('./models/Service');
const Dependency = require('./models/Dependency');

const SEED_SERVICES = [
  { name: 'Auth API', owner: 'Priya', environment: 'Prod', tier: 'Critical', position: { x: 100, y: 200 } },
  { name: 'User DB', owner: 'Rohan', environment: 'Prod', tier: 'Critical', position: { x: 100, y: 40 } },
  { name: 'Orders API', owner: 'Keerthi', environment: 'Prod', tier: 'High', position: { x: 380, y: 200 } },
  { name: 'Payments API', owner: 'Ananya', environment: 'Prod', tier: 'Critical', position: { x: 660, y: 120 } },
  { name: 'Email Worker', owner: 'Vikram', environment: 'Prod', tier: 'Standard', position: { x: 660, y: 300 } },
  { name: 'Redis Cache', owner: 'Rohan', environment: 'Prod', tier: 'High', position: { x: 380, y: 40 } },
  { name: 'Notification Service', owner: 'Meera', environment: 'Prod', tier: 'Standard', position: { x: 940, y: 120 } },
  { name: 'Analytics Worker', owner: 'Arjun', environment: 'Prod', tier: 'Standard', position: { x: 940, y: 300 } },
];

const SEED_EDGES = [
  { sourceName: 'User DB', targetName: 'Auth API', type: 'db' },
  { sourceName: 'Auth API', targetName: 'Orders API', type: 'sync' },
  { sourceName: 'Orders API', targetName: 'Payments API', type: 'sync' },
  { sourceName: 'Orders API', targetName: 'Email Worker', type: 'async' },
  { sourceName: 'Redis Cache', targetName: 'Orders API', type: 'db' },
  { sourceName: 'Payments API', targetName: 'Notification Service', type: 'async' },
  { sourceName: 'Payments API', targetName: 'Analytics Worker', type: 'async' },
];

const seed = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('Missing MONGO_URI in environment');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  const byName = {};

  for (const svc of SEED_SERVICES) {
    const doc = await Service.findOneAndUpdate(
      { name: svc.name },
      { $setOnInsert: svc },
      { upsert: true, returnDocument: 'after' }
    );
    byName[svc.name] = doc._id;
  }

  let createdEdges = 0;

  for (const edge of SEED_EDGES) {
    const sourceId = byName[edge.sourceName];
    const targetId = byName[edge.targetName];
    if (!sourceId || !targetId) continue;

    const existing = await Dependency.findOne({ source: sourceId, target: targetId });
    if (existing) {
      existing.type = edge.type; // backfills edges saved before `type` existed
      await existing.save();
    } else {
      await Dependency.create({
        source: sourceId,
        target: targetId,
        type: edge.type,
      });
      createdEdges += 1;
    }
  }

  console.log(`Seed complete: ${Object.keys(byName).length} services ready, ${createdEdges} new edges added.`);
  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});