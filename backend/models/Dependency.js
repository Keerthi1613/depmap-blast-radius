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
  },
  { timestamps: true }
);

dependencySchema.index({ source: 1, target: 1 }, { unique: true });

dependencySchema.pre('validate', function (next) {
  if (this.source && this.target && this.source.toString() === this.target.toString()) {
    return next(new Error('A service cannot depend on itself.'));
  }
  next();
});

module.exports = mongoose.model('Dependency', dependencySchema);