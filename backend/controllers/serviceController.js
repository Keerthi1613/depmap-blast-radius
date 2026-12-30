const mongoose = require('mongoose');
const Service = require('../models/Service');
const Dependency = require('../models/Dependency');
const { calculateBlastRadius } = require('../services/blastRadius');

const ALLOWED_SERVICE_FIELDS = [
  'name',
  'owner',
  'environment',
  'tier',
  'description',
  'position',
];

function pickAllowedFields(body) {
  const updates = {};
  for (const key of ALLOWED_SERVICE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      updates[key] = body[key];
    }
  }
  return updates;
}

exports.getServices = async (_req, res, next) => {
  try {
    const services = await Service.find().sort({ createdAt: 1 });
    res.json(services);
  } catch (err) {
    next(err);
  }
};

exports.createService = async (req, res, next) => {
  try {
    const payload = pickAllowedFields(req.body || {});
    if (!payload.name || typeof payload.name !== 'string' || !payload.name.trim()) {
      return res.status(400).json({ message: 'Service name is required' });
    }
    payload.name = payload.name.trim();

    const service = await Service.create(payload);
    res.status(201).json(service);
  } catch (err) {
    next(err);
  }
};

exports.updateService = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid service ID' });
    }

    const updates = pickAllowedFields(req.body || {});
    if (updates.name !== undefined) {
      if (typeof updates.name !== 'string' || !updates.name.trim()) {
        return res.status(400).json({ message: 'Service name must be a non-empty string' });
      }
      updates.name = updates.name.trim();
    }

    const service = await Service.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!service) return res.status(404).json({ message: 'Service not found' });
    res.json(service);
  } catch (err) {
    next(err);
  }
};

exports.deleteService = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid service ID' });
    }

    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) return res.status(404).json({ message: 'Service not found' });

    await Dependency.deleteMany({
      $or: [{ source: service._id }, { target: service._id }],
    });

    res.json({ message: 'Service and its edges deleted' });
  } catch (err) {
    next(err);
  }
};

exports.getImpact = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid service ID' });
    }

    const target = await Service.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'Service not found' });

    const [services, dependencies] = await Promise.all([
      Service.find().lean(),
      Dependency.find().lean(),
    ]);

    const result = calculateBlastRadius(target._id, services, dependencies);
    res.json({
      sourceServiceName: target.name,
      ...result,
      affectedServices: services.filter((s) =>
        result.impactedServices.some((i) => i.serviceId === String(s._id))
      ),
    });
  } catch (err) {
    next(err);
  }
};