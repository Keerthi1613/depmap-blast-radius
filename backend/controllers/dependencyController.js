const Dependency = require('../models/Dependency');

exports.getDependencies = async (_req, res, next) => {
  try {
    const dependencies = await Dependency.find().sort({ createdAt: 1 });
    res.json(dependencies);
  } catch (err) {
    next(err);
  }
};

exports.createDependency = async (req, res, next) => {
  try {
    const { source, target } = req.body;
    if (!source || !target) {
      return res.status(400).json({ message: 'Both source and target are required.' });
    }
    if (source === target) {
      return res.status(400).json({ message: 'A service cannot depend on itself.' });
    }
    const dependency = await Dependency.create({ source, target });
    res.status(201).json(dependency);
  } catch (err) {
    next(err);
  }
};

exports.deleteDependency = async (req, res, next) => {
  try {
    const dep = await Dependency.findByIdAndDelete(req.params.id);
    if (!dep) return res.status(404).json({ message: 'Dependency not found' });
    res.json({ message: 'Dependency deleted' });
  } catch (err) {
    next(err);
  }
};