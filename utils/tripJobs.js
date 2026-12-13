const Trip = require('../models/Trip');
const currentTrip = require('./currentTrip');
const { runInTrip } = require('./tripContext');

// עבודות שהשרת מריץ בעצמו (תזכורות, אירועים ומשימות קבועים) רצות לכל טיול בנפרד, בהקשר של הטיול,
// כך שכל שאילתה מסוננת לטיול הזה (utils/tripScope.js). בלי טיול במסד: פעם אחת, כמו קודם
const forEachTrip = async (fn) => {
  if (!currentTrip.primaryTrip()._id) return [await fn()];
  const ids = await Trip.find().select('_id').lean();
  const results = [];
  for (const { _id } of ids) {
    const trip = await currentTrip.byId(_id);
    if (!trip) continue;
    try {
      results.push(await runInTrip(trip, fn));
    } catch (err) {
      console.error(`Trip job failed for ${_id}`, err);
    }
  }
  return results;
};

module.exports = { forEachTrip };
