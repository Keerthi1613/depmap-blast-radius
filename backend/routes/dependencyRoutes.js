const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const requireAuth = require('../middleware/auth');
const { requireRole } = requireAuth;
const Dependency = require('../models/Dependency');
const Service = require('../models/Service');

function createsCycle(edges, sourceId, targetId) {
  const src = String(sourceId);
  const tgt = String(targetId);
  if (src === tgt) return true;

  const adj = new Map();
  for (const edge of edges) {
    const s = String(edge.source);
    const t = String(edge.target);
    if (!adj.has(s)) adj.set(s, []);
    adj.get(s).push(t);
  }

  const stack = [tgt];
  const visited = new Set();

  while (stack.length > 0) {
    const curr = stack.pop();
    if (curr === src) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);

    for (const next of adj.get(curr) || []) {
      if (!visited.has(next)) stack.push(next);
    }
  }

  return false;
}

// Public: List all dependencies (Viewer)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const deps = await Dependency.find().populate('source target');
    res.json(deps);
  } catch (err) {
    next(err);
  }
});

// Protected: Create a dependency edge (Admin only)
router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { source, target, type } = req.body;

    if (!source || !target) {
      return res.status(400).json({ message: 'source and target are required' });
    }

    if (!mongoose.isValidObjectId(source) || !mongoose.isValidObjectId(target)) {
      return res.status(400).json({ message: 'Invalid source or target service ID' });
    }

    if (String(source) === String(target)) {
      return res.status(400).json({ message: 'Self-dependencies are not allowed' });
    }

    const [sourceExists, targetExists] = await Promise.all([
      Service.exists({ _id: source }),
      Service.exists({ _id: target }),
    ]);
    if (!sourceExists || !targetExists) {
      return res.status(404).json({ message: 'Source or target service not found' });
    }

    const existingEdges = await Dependency.find().lean();
    const duplicate = existingEdges.some(
      (e) => String(e.source) === String(source) && String(e.target) === String(target)
    );
    if (duplicate) {
      return res.status(409).json({ message: 'This dependency already exists' });
    }

    if (createsCycle(existingEdges, source, target)) {
      return res.status(400).json({ message: 'Dependency would create a cycle' });
    }

    const allowedTypes = ['sync', 'async', 'db'];
    const dep = new Dependency({
      source,
      target,
      type: allowedTypes.includes(type) ? type : 'sync',
    });

    const saved = await dep.save();
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

// Protected: Delete a dependency edge (Admin only)
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid dependency ID' });
    }

    const deleted = await Dependency.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Dependency not found' });
    res.json({ message: 'Dependency deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;