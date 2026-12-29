const Service = require('../models/Service');
const Dependency = require('../models/Dependency');
const { calculateBlastRadius } = require('../services/blastRadius');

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
    const service = await Service.create(req.body);
    res.status(201).json(service);
  } catch (err) {
    next(err);
  }
};

exports.updateService = async (req, res, next) => {
  try {
    const service = await Service.findByIdAndUpdate(req.params.id, req.body, {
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
    });
  } catch (err) {
    next(err);
  }
};