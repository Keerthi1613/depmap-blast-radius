const express = require('express');
const router = express.Router();
const requireAuth = require('../middleware/auth');
const Dependency = require('../models/Dependency');

// Public: List all dependencies (Viewer)
router.get('/', async (req, res) => {
  try {
    const deps = await Dependency.find().populate('source target');
    res.json(deps);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Protected: Create a dependency edge (Admin only)
router.post('/', requireAuth, async (req, res) => {
  try {
    const dep = new Dependency(req.body);
    const saved = await dep.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Protected: Delete a dependency edge (Admin only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await Dependency.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Dependency not found' });
    res.json({ message: 'Dependency deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;