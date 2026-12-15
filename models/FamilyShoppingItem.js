const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// פריט ברשימת הקניות המשותפת של משפחה (routes/shoppingList.js): כל בני המשפחה רואים, מוסיפים ומסמנים.
// הרשימה האישית נשמרת בנפרד, אצל המשתמש בטיול (shoppingList)
const familyShoppingItemSchema = new mongoose.Schema({
  family: { type: String, required: true, index: true },
  text: { type: String, required: true, trim: true },
  forWhom: { type: String, default: '' },
  day: { type: String, default: '' },
  bought: { type: Boolean, default: false },
  boughtBy: { type: ObjectId, ref: 'User', default: null },
  addedBy: { type: ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
familyShoppingItemSchema.plugin(tripScope);

module.exports = mongoose.models.FamilyShoppingItem || mongoose.model('FamilyShoppingItem', familyShoppingItemSchema);
