const mongoose = require('mongoose');

const dependencySchema = new mongoose.Schema(
  {
    source: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    target: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    type: { type: String, enum: ['sync', 'async', 'db'], default: 'sync' },
  },
  { timestamps: true }
);

dependencySchema.index({ source: 1, target: 1 }, { unique: true });

dependencySchema.pre('validate', function () {
  if (this.source && this.target && this.source.toString() === this.target.toString()) {
    throw (new Error('A service cannot depend on itself.'));
  }
});

module.exports = mongoose.model('Dependency', dependencySchema);