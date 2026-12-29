const express = require('express');
const router = express.Router();
const requireAuth = require('../middleware/auth');
const Service = require('../models/Service');
const Dependency = require('../models/Dependency');

// Public: List all services (Viewer)
router.get('/', async (req, res) => {
  try {
    const services = await Service.find();
    res.json(services);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public: Compute downstream blast radius (Viewer)
router.get('/:id/blast-radius', async (req, res) => {
  try {
    const startId = req.params.id;
    const deps = await Dependency.find();

    const visited = new Set();
    const queue = [startId];

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const dep of deps) {
        const s = dep.source.toString();
        const t = dep.target.toString();
        if (s === curr && !visited.has(t) && t !== startId) {
          visited.add(t);
          queue.push(t);
        }
      }
    }

    const affectedServices = await Service.find({ _id: { $in: Array.from(visited) } });
    res.json({ affectedServices });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Protected: Create a service (Admin only)
router.post('/', requireAuth, async (req, res) => {
  try {
    const service = new Service(req.body);
    const saved = await service.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Protected: Update a service / node position (Admin only)
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const updated = await Service.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Service not found' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Protected: Delete a service and its connected dependencies (Admin only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await Service.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Service not found' });
    await Dependency.deleteMany({
      $or: [{ source: req.params.id }, { target: req.params.id }],
    });
    res.json({ message: 'Service deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;