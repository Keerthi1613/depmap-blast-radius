const mongoose = require('mongoose');

const impactedSnapshotSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    owner: { type: String, required: true },
    depth: { type: Number, required: true },
    impactLevel: { type: String, enum: ['direct', 'indirect'], required: true },
  },
  { _id: false }
);

const changeNoticeSchema = new mongoose.Schema(
  {
    sourceServiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    sourceServiceName: { type: String, required: true },
    summary: { type: String, required: true, trim: true },
    plannedFor: { type: Date, default: null },
    impactedServices: { type: [impactedSnapshotSchema], default: [] },
    ownersToNotify: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ChangeNotice', changeNoticeSchema);