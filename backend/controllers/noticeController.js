const ChangeNotice = require('../models/ChangeNotice');
const Service = require('../models/Service');
const Dependency = require('../models/Dependency');
const { calculateBlastRadius } = require('../services/blastRadius');

exports.getNotices = async (_req, res, next) => {
  try {
    const notices = await ChangeNotice.find().sort({ createdAt: -1 });
    res.json(notices);
  } catch (err) {
    next(err);
  }
};

exports.createNotice = async (req, res, next) => {
  try {
    const { sourceServiceId, summary, plannedFor } = req.body;
    if (!sourceServiceId || !summary) {
      return res.status(400).json({ message: 'sourceServiceId and summary are required.' });
    }

    const sourceService = await Service.findById(sourceServiceId);
    if (!sourceService) return res.status(404).json({ message: 'Service not found' });

    const [services, dependencies] = await Promise.all([
      Service.find().lean(),
      Dependency.find().lean(),
    ]);

    const blast = calculateBlastRadius(sourceService._id, services, dependencies);

    const notice = await ChangeNotice.create({
      sourceServiceId: sourceService._id,
      sourceServiceName: sourceService.name,
      summary,
      plannedFor: plannedFor || null,
      impactedServices: blast.impactedServices,
      ownersToNotify: blast.ownersToNotify,
    });

    res.status(201).json(notice);
  } catch (err) {
    next(err);
  }
};